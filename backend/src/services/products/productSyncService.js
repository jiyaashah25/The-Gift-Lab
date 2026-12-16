import { randomUUID } from 'node:crypto';
import { env, isSerpApiConfigured, isSerperConfigured } from '../../config/env.js';
import { getDb } from '../../config/firebaseAdmin.js';
import { CURATED_CATALOGUE } from './curatedCatalogueData.js';
import { FIRESTORE_WRITE_BATCH_SIZE, chunkCatalogueRecords, readStoredGiftRecords } from './firestoreCatalogueService.js';
import { getProductDeduplicationKeys } from './productNormalizer.js';
import { DISCOVERY_CATEGORIES, DISCOVERY_QUERY_PLAN } from './productDiscoveryQueries.js';
import { DISCOVERED_SOURCE, buildDiscoveredCandidate, canonicalProductUrl } from './productDiscoveryRecords.js';
import { extractStores, selectApprovedOffer } from './productDetailLookup.js';
import { SerpApiError, isProviderQuotaError, scrubSecrets, searchGoogleProductOffers, searchGoogleShopping } from './serpApiClient.js';
import { normalizeSerperShoppingItem, searchSerperShopping } from './serperClient.js';
import { logger } from '../../utils/logger.js';

export const SYNC_STATE_COLLECTION = 'productSyncState';
export const QUOTA_DOC = 'serpapi-quota';
export const LOCK_DOC = 'sync-lock';
export const SERPER_QUOTA_DOC = 'serper-quota';
export const LOCK_TTL_MS = 20 * 60 * 1000;
// The lease is renewed well inside its TTL, so several renewals could fail before the lease would lapse.
export const LEASE_HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS_PER_QUERY = 2;

// Process-level guard so overlapping calls inside one instance never start a second run.
let activeRunInProcess = false;

export function istDateKey(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(date);
}

/** Fresh API values win, but null, undefined and empty fields never erase existing data. */
export function mergeDiscoveredRecord(existing, incoming) {
    const merged = { ...existing };
    for (const [key, value] of Object.entries(incoming)) {
        const isEmpty =
            value === null ||
            value === undefined ||
            value === '' ||
            (Array.isArray(value) && value.length === 0);
        if (isEmpty && existing[key] !== undefined) continue;
        merged[key] = value;
    }
    return merged;
}

export function validateDiscoveredRecord(record) {
    const errors = [];
    if (typeof record?.id !== 'string' || !record.id.startsWith('serpapi-')) errors.push('id');
    if (typeof record?.title !== 'string' || !record.title.trim()) errors.push('title');
    if (typeof record?.price !== 'number' || !Number.isFinite(record.price) || record.price <= 0) errors.push('price');
    if (record?.currency !== 'INR') errors.push('currency');
    if (record?.priceStatus !== 'indicative') errors.push('priceStatus');
    if (!/^https:\/\//.test(record?.productUrl || '')) errors.push('productUrl');
    if (!DISCOVERY_CATEGORIES.includes(record?.interests?.[0])) errors.push('interests');
    return errors;
}

/** Reserves one SerpApi search unit in a transaction. Returns the query index to use, or null when the daily limit is reached. */
async function reserveSearchUnit(db, { dailyLimit, now, advanceCursor, queryCount }) {
    const ref = db.collection(SYNC_STATE_COLLECTION).doc(QUOTA_DOC);
    const today = istDateKey(now);
    return db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        const data = snapshot.exists ? snapshot.data() : {};
        const sameDay = data.date === today;
        const used = sameDay ? Number(data.searchesUsed || 0) : 0;
        const cursor = Number(data.cursor || 0);
        if (used >= dailyLimit) return { ok: false, used, cursor, date: today };

        const next = {
            date: today,
            searchesUsed: used + 1,
            cursor: advanceCursor ? (cursor + 1) % queryCount : cursor,
            updatedAt: now.toISOString(),
        };
        tx.set(ref, { ...data, ...next }, { merge: true });
        return { ok: true, queryIndex: cursor % queryCount, used: used + 1, date: today };
    });
}

/** Reserves one Serper unit. Separate document from SerpApi's quota, with its own rotation cursor. */
async function reserveSerperUnit(db, { dailyLimit, now, queryCount }) {
    const ref = db.collection(SYNC_STATE_COLLECTION).doc(SERPER_QUOTA_DOC);
    const today = istDateKey(now);
    return db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        const data = snapshot.exists ? snapshot.data() : {};
        const used = data.date === today ? Number(data.searchesUsed || 0) : 0;
        const cursor = Number(data.cursor || 0);
        if (used >= dailyLimit) return { ok: false, used, date: today };
        tx.set(ref, {
            ...data,
            date: today,
            searchesUsed: used + 1,
            cursor: (cursor + 1) % queryCount,
            updatedAt: now.toISOString(),
        }, { merge: true });
        return { ok: true, queryIndex: cursor % queryCount, used: used + 1, date: today };
    });
}

async function acquireLease(db, runId, now) {
    const ref = db.collection(SYNC_STATE_COLLECTION).doc(LOCK_DOC);
    return db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        const current = snapshot.exists ? snapshot.data() : null;
        const stillHeld = current && current.expiresAt && Date.parse(current.expiresAt) > now.getTime();
        if (stillHeld) return false;
        tx.set(ref, { runId, acquiredAt: now.toISOString(), expiresAt: new Date(now.getTime() + LOCK_TTL_MS).toISOString() });
        return true;
    });
}

async function releaseLease(db, runId) {
    const ref = db.collection(SYNC_STATE_COLLECTION).doc(LOCK_DOC);
    await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        if (snapshot.exists && snapshot.data().runId === runId) tx.delete(ref);
    });
}

/**
 * Extends the lock lease by LOCK_TTL_MS, but only when this run still owns a live lease.
 * Everything happens inside one transaction, so a lease that another run has replaced is never extended.
 * `nowMs` is the lease clock (epoch milliseconds), deliberately separate from the sync's quota `now`.
 * Resolves to { ok: true, expiresAt, expiresAtMs } or { ok: false, reason } where reason is one of
 * 'missing', 'owner-mismatch', 'invalid-expiry' or 'expired'. Firestore errors are not swallowed: they reject.
 */
export async function renewLease(db, runId, nowMs = Date.now()) {
    const ref = db.collection(SYNC_STATE_COLLECTION).doc(LOCK_DOC);
    return db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists) return { ok: false, reason: 'missing' };
        const current = snapshot.data();
        if (!current || current.runId !== runId) return { ok: false, reason: 'owner-mismatch' };
        const currentExpiryMs = Date.parse(current.expiresAt);
        if (!Number.isFinite(currentExpiryMs)) return { ok: false, reason: 'invalid-expiry' };
        // Same rule as acquireLease: a lease is live only while expiresAt is strictly in the future.
        if (currentExpiryMs <= nowMs) return { ok: false, reason: 'expired' };
        const expiresAtMs = nowMs + LOCK_TTL_MS;
        const expiresAt = new Date(expiresAtMs).toISOString();
        tx.set(ref, { ...current, expiresAt, renewedAt: new Date(nowMs).toISOString() });
        return { ok: true, expiresAt, expiresAtMs };
    });
}

/** Thrown at a checkpoint when this run can no longer prove it owns the Firestore lease. */
export class LeaseLostError extends Error {
    constructor(reason, detail) {
        super(`Product sync lease lost (${reason})${detail ? `: ${detail}` : ''}.`);
        this.name = 'LeaseLostError';
        this.reason = reason;
    }
}

/**
 * Keeps the lease alive while a run is working and answers "do I still own it?" without a Firestore read.
 * - One renewal transaction at a time: a tick that fires while one is in flight is skipped.
 * - Any failed renewal (lost ownership, expiry, or a Firestore error) marks the lease lost for good.
 * - The run is also treated as lost when the last confirmed expiry has passed, because ownership
 *   can no longer be confirmed (for example the event loop was blocked and ticks were missed).
 * - stop() clears the timer and waits for any in-flight renewal, so release never races a renewal.
 */
function startLeaseHeartbeat({ database, runId, leaseClock, intervalMs, timers, initialExpiresAtMs }) {
    const state = {
        lost: false,
        lostReason: null,
        lostDetail: null,
        stopped: false,
        inFlight: null,
        expiresAtMs: initialExpiresAtMs,
        renewals: 0,
    };

    const markLost = (reason, detail) => {
        if (state.lost) return;
        state.lost = true;
        state.lostReason = reason;
        state.lostDetail = detail || null;
        logger.error(JSON.stringify({ event: 'product_sync_lease_lost', runId, reason }));
    };

    const renewOnce = async () => {
        const startedMs = leaseClock();
        try {
            const result = await renewLease(database, runId, startedMs);
            if (result.ok) {
                state.expiresAtMs = result.expiresAtMs;
                state.renewals += 1;
            } else {
                markLost(result.reason);
            }
        } catch (err) {
            markLost('renewal-error', scrubSecrets(err?.message || 'lease renewal failed'));
        }
    };

    const tick = () => {
        if (state.stopped || state.lost || state.inFlight) return;
        // renewOnce never rejects, so the stored promise is always safe to await.
        state.inFlight = renewOnce().finally(() => { state.inFlight = null; });
    };

    const handle = timers.setInterval(tick, intervalMs);
    // A pending heartbeat must never keep the Node process alive by itself.
    if (handle && typeof handle.unref === 'function') handle.unref();

    return {
        state,
        /** Throws LeaseLostError unless this run can still prove it owns a live lease. */
        assertOwned() {
            if (!state.lost && leaseClock() >= state.expiresAtMs) {
                markLost('expired', 'the last confirmed lease expiry has passed');
            }
            if (state.lost) throw new LeaseLostError(state.lostReason, state.lostDetail);
        },
        async stop() {
            state.stopped = true;
            timers.clearInterval(handle);
            if (state.inFlight) await state.inFlight;
        },
    };
}

function emptySummary(trigger, runId, startedAt) {
    return {
        runId,
        trigger,
        status: 'completed',
        startedAt,
        finishedAt: null,
        searchesAttempted: 0,
        searchesSucceeded: 0,
        queriesRun: [],
        rawResultsSeen: 0,
        productsDiscovered: 0,
        accepted: 0,
        created: 0,
        updated: 0,
        unchanged: 0,
        skipped: 0,
        persistenceFailures: 0,
        lookupsAttempted: 0,
        lookupsResolved: 0,
        rejected: {},
        errors: [],
        diagnostics: {
            providerFallbacks: 0,
            serperSkips: {},
            searchResultsReceived: 0,
            directMerchantLinks: 0,
            lookupCandidates: 0,
            storesSeen: 0,
            storeRejections: {},
            persistenceFailures: 0,
        },
    };
}

function bump(map, key) {
    map[key] = (map[key] || 0) + 1;
}

/**
 * Runs one discovery sync: reserves quota, searches the next rotated queries, validates results
 * and upserts accepted products into the `gifts` collection. Never deletes or overwrites curated products.
 */
export async function runProductDiscoverySync({
    trigger = 'manual',
    db = null,
    searchFn = searchGoogleShopping,
    now = new Date(),
    dailySearchLimit = env.serpApi.dailySearchLimit,
    maxSearchesPerRun = env.serpApi.maxSearchesPerRun,
    maxLookupsPerRun = env.serpApi.maxLookupsPerRun,
    searchOffersFn = searchGoogleProductOffers,
    queryPlan = DISCOVERY_QUERY_PLAN,
    staticProducts = CURATED_CATALOGUE,
    readExistingRecords = null,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    retryDelayMs = 1500,
    apiKeyConfigured = isSerpApiConfigured(),
    serperEnabled = isSerperConfigured(),
    serperSearchFn = searchSerperShopping,
    serperDailySearchLimit = env.serper.dailySearchLimit,
    serperMaxSearchesPerRun = env.serper.maxSearchesPerRun,
    // Lease timing is separate from `now` (which only drives quota dates). Injectable so tests never wait.
    leaseClock = () => Date.now(),
    heartbeatIntervalMs = LEASE_HEARTBEAT_INTERVAL_MS,
    heartbeatTimers = { setInterval: (...args) => setInterval(...args), clearInterval: (...args) => clearInterval(...args) },
} = {}) {
    const runId = randomUUID();
    const summary = emptySummary(trigger, runId, now.toISOString());

    if (!apiKeyConfigured) {
        return { ...summary, status: 'skipped', reason: 'SERPAPI_API_KEY is not configured.', finishedAt: now.toISOString() };
    }
    if (activeRunInProcess) {
        return { ...summary, status: 'busy', reason: 'A product sync is already running.', finishedAt: now.toISOString() };
    }

    activeRunInProcess = true;
    let database = null;
    let leaseHeld = false;
    let heartbeat = null;
    // Safe no-op until the lease is held, so every checkpoint below can call it unconditionally.
    let assertLeaseOwned = () => { };
    try {
        database = db || getDb();
        // Read the lease clock before acquiring and persist that same instant, so Firestore's acquiredAt/expiresAt
        // and the heartbeat's local expiry share one clock. `now` is only the quota date and is not used for the lease.
        const acquireStartedMs = leaseClock();
        leaseHeld = await acquireLease(database, runId, new Date(acquireStartedMs));
        if (!leaseHeld) {
            return { ...summary, status: 'busy', reason: 'Another product sync holds the lock.', finishedAt: new Date().toISOString() };
        }
        const safeInterval = Number.isFinite(heartbeatIntervalMs) && heartbeatIntervalMs > 0 && heartbeatIntervalMs < LOCK_TTL_MS
            ? heartbeatIntervalMs
            : LEASE_HEARTBEAT_INTERVAL_MS;
        heartbeat = startLeaseHeartbeat({
            database,
            runId,
            leaseClock,
            intervalMs: safeInterval,
            timers: heartbeatTimers,
            initialExpiresAtMs: acquireStartedMs + LOCK_TTL_MS,
        });
        assertLeaseOwned = () => heartbeat.assertOwned();

        const candidates = [];
        const queryCount = queryPlan.length;
        // Every SerpApi call, including retries, counts toward the per-run cap and the daily limit.
        let unitsThisRun = 0;
        // A slice of the run cap is kept for product-detail lookups so they cannot be starved by searches.
        const lookupReserve = Math.min(maxLookupsPerRun, Math.max(0, maxSearchesPerRun - 1));
        const searchCap = maxSearchesPerRun - lookupReserve;
        const lookupQueue = [];
        summary.lookupsAttempted = 0;
        summary.lookupsResolved = 0;
        summary.serperSearchesAttempted = 0;
        summary.serperSearchesSucceeded = 0;
        const reserve = async (advanceCursor, cap = searchCap) => {
            if (unitsThisRun >= cap) return { ok: false, runCapReached: true };
            assertLeaseOwned(); // never spend SerpApi quota after the lease is lost
            const reservation = await reserveSearchUnit(database, {
                dailyLimit: dailySearchLimit,
                now,
                advanceCursor,
                queryCount,
            });
            if (reservation.ok) unitsThisRun += 1;
            return reservation;
        };

        // Serper fallback. Separate quota document, separate rotation cursor and separate per-run cap.
        // SerpApi's quota is never charged for a Serper call, and a Serper call never uses a SerpApi lookup.
        const serperAvailable = Boolean(serperEnabled);
        let serperUnitsThisRun = 0;
        let serpApiBlocked = false;

        const runSerperFallback = async () => {
            if (!serperAvailable) return null;
            if (serperUnitsThisRun >= serperMaxSearchesPerRun) {
                bump(summary.diagnostics.serperSkips, 'run-cap');
                return null;
            }
            assertLeaseOwned(); // never spend Serper quota after the lease is lost
            const reservation = await reserveSerperUnit(database, {
                dailyLimit: serperDailySearchLimit,
                now,
                queryCount,
            });
            if (!reservation.ok) {
                bump(summary.diagnostics.serperSkips, 'daily-limit');
                return null;
            }
            serperUnitsThisRun += 1;
            const entry = queryPlan[reservation.queryIndex];
            summary.serperSearchesAttempted += 1;
            summary.diagnostics.providerFallbacks += 1;
            summary.queriesRun.push(`serper:${entry.query}`);
            assertLeaseOwned(); // before the Serper request (the reservation above was async)
            try {
                const json = await serperSearchFn(entry.query);
                assertLeaseOwned(); // right after the request, before any result is used
                summary.serperSearchesSucceeded += 1;
                return { entry, items: Array.isArray(json?.shopping) ? json.shopping : [] };
            } catch (err) {
                if (err instanceof LeaseLostError) throw err;
                assertLeaseOwned(); // a failed request still must not lead to further work after a lost lease
                const kind = err?.kind || 'unexpected';
                summary.errors.push({ query: entry.query, kind: `serper-${kind}`, message: scrubSecrets(err?.message) });
                logger.warn(JSON.stringify({ event: 'product_sync_serper_failed', runId, kind }));
                return null;
            }
        };

        const processItems = (items, entry, provider) => {
            summary.rawResultsSeen += items.length;
            summary.diagnostics.searchResultsReceived += items.length;
            for (const rawItem of items) {
                const item = provider === 'serper' ? normalizeSerperShoppingItem(rawItem) : rawItem;
                const outcome = buildDiscoveredCandidate(item, entry, { allowLookup: provider !== 'serper' });
                if (outcome.record) {
                    summary.diagnostics.directMerchantLinks += 1;
                    if (provider === 'serper') outcome.record.discoveryProvider = 'serper';
                    candidates.push(outcome.record);
                } else {
                    bump(summary.rejected, outcome.rejected);
                    if (outcome.lookupCandidate) {
                        lookupQueue.push({
                            productId: outcome.productId,
                            pageToken: outcome.pageToken,
                            title: outcome.title,
                            entry: outcome.entry,
                        });
                    }
                }
            }
        };

        // Each iteration spends one SerpApi unit, or one Serper fallback unit once SerpApi is blocked.
        // The guard guarantees termination even if a provider keeps failing.
        const maxIterations = searchCap + serperMaxSearchesPerRun + 1;
        for (let guard = 0; guard < maxIterations; guard += 1) {
            if (!serpApiBlocked) {
                if (unitsThisRun >= searchCap) break;

                const reservation = await reserve(true);
                if (!reservation.ok) {
                    // SerpApi's daily quota is spent. Stop using SerpApi for the rest of this run.
                    serpApiBlocked = true;
                    summary.status = 'quota-exhausted';
                    summary.quota = { date: reservation.date, used: reservation.used, dailyLimit: dailySearchLimit };
                } else {
                    const entry = queryPlan[reservation.queryIndex];
                    summary.queriesRun.push(entry.query);
                    summary.searchesAttempted += 1;

                    let shoppingResults = null;
                    let lastKind = null;
                    for (let tryNumber = 1; tryNumber <= MAX_ATTEMPTS_PER_QUERY && shoppingResults === null; tryNumber += 1) {
                        if (tryNumber > 1) {
                            const retryReservation = await reserve(false);
                            if (!retryReservation.ok) break;
                            summary.searchesAttempted += 1;
                            await sleep(retryDelayMs);
                        }
                        assertLeaseOwned(); // before the SerpApi request (reservation and retry delay are async)
                        try {
                            const json = await searchFn(entry.query);
                            assertLeaseOwned(); // right after the request, before any result is used
                            shoppingResults = Array.isArray(json?.shopping_results) ? json.shopping_results : [];
                            summary.searchesSucceeded += 1;
                        } catch (err) {
                            if (err instanceof LeaseLostError) throw err;
                            assertLeaseOwned(); // a failed request still must not lead to further work after a lost lease
                            const kind = err instanceof SerpApiError ? err.kind : 'unexpected';
                            lastKind = kind;
                            summary.errors.push({ query: entry.query, kind, message: scrubSecrets(err.message) });
                            logger.warn(JSON.stringify({ event: 'product_sync_search_failed', runId, query: entry.query, kind }));
                            if (!(err instanceof SerpApiError && err.retryable)) break;
                        }
                    }

                    if (shoppingResults) {
                        processItems(shoppingResults, entry, 'serpapi');
                        continue;
                    }
                    // Only a genuine quota or rate-limit response (after retries) moves the run to Serper.
                    // Authentication errors and malformed responses never do.
                    if (isProviderQuotaError({ kind: lastKind })) {
                        serpApiBlocked = true;
                        summary.quota = summary.quota || { date: istDateKey(now), reason: 'rate-limited', dailyLimit: dailySearchLimit };
                    } else {
                        continue;
                    }
                }
            }

            const fallback = await runSerperFallback();
            if (!fallback) break;
            processItems(fallback.items, fallback.entry, 'serper');
        }

        // SerpApi is blocked for this run (daily quota or rate limit). The run is covered only when a Serper
        // search succeeded; otherwise it must not look completed. Other errors still make it partial below.
        if (serpApiBlocked) {
            if (summary.serperSearchesSucceeded > 0) {
                // The SerpApi quota or rate-limit responses that caused the fallback are covered by Serper:
                // count them in diagnostics instead of treating them as run errors.
                const covered = summary.errors.filter((e) => e.kind === 'rate_limited' || e.kind === 'quota_exhausted');
                summary.errors = summary.errors.filter((e) => !covered.includes(e));
                summary.diagnostics.coveredQuotaErrors = covered.length;
                if (summary.status === 'quota-exhausted') summary.status = 'completed';
            } else {
                summary.status = 'quota-exhausted';
            }
        }

        summary.diagnostics.lookupCandidates = lookupQueue.length;
        // Strict lookup budget: only the first promising candidates, each one counted against the same quota.
        for (const candidate of lookupQueue) {
            if (summary.lookupsAttempted >= lookupReserve) break;
            const reservation = await reserve(false, maxSearchesPerRun);
            if (!reservation.ok) break;
            summary.lookupsAttempted += 1;
            summary.searchesAttempted += 1;
            assertLeaseOwned(); // before the product-detail lookup (the reservation above was async)
            try {
                const identifier = candidate.pageToken ? { pageToken: candidate.pageToken } : { productId: candidate.productId };
                const json = await searchOffersFn(identifier);
                assertLeaseOwned(); // right after the lookup, before its result is used
                const stores = extractStores(json);
                summary.diagnostics.storesSeen += stores.length;
                const outcome = selectApprovedOffer(stores, candidate);
                for (const [reason, count] of Object.entries(outcome.sellerReasons || {})) {
                    summary.diagnostics.storeRejections[reason] = (summary.diagnostics.storeRejections[reason] || 0) + count;
                }
                if (outcome.record) {
                    candidates.push(outcome.record);
                    summary.lookupsResolved += 1;
                } else {
                    bump(summary.rejected, `lookup-${outcome.rejected}`);
                }
            } catch (err) {
                if (err instanceof LeaseLostError) throw err;
                assertLeaseOwned(); // a failed lookup still must not lead to further work after a lost lease
                const kind = err instanceof SerpApiError ? err.kind : 'unexpected';
                summary.errors.push({ query: candidate.entry.query, kind: `lookup-${kind}`, message: scrubSecrets(err.message) });
                logger.warn(JSON.stringify({ event: 'product_sync_lookup_failed', runId, kind }));
            }
        }

        assertLeaseOwned(); // searching and lookups are done: confirm ownership before any processing
        const existingRecords = readExistingRecords
            ? await readExistingRecords()
            : await readStoredGiftRecords(database);
        const protectedKeys = new Set();
        for (const product of [...staticProducts, ...existingRecords.filter((rec) => rec.source !== DISCOVERED_SOURCE)]) {
            for (const key of getProductDeduplicationKeys(product)) protectedKeys.add(key);
        }
        const existingDiscovered = new Map(
            existingRecords.filter((rec) => rec.source === DISCOVERED_SOURCE).map((rec) => [rec.id, rec])
        );
        const nowIso = now.toISOString();
        const seenIds = new Set();
        const seenUrls = new Set();
        const discoveredOwnerByUrl = new Map();
        for (const rec of existingDiscovered.values()) {
            if (rec.productUrl) discoveredOwnerByUrl.set(canonicalProductUrl(rec.productUrl), rec.id);
        }
        const writes = [];

        summary.productsDiscovered = candidates.length;
        for (const record of candidates) {
            const validationErrors = validateDiscoveredRecord(record);
            if (validationErrors.length) {
                bump(summary.rejected, 'failed-validation');
                continue;
            }
            if (seenIds.has(record.id)) {
                summary.skipped += 1;
                continue;
            }
            const urlKey = canonicalProductUrl(record.productUrl);
            if (seenUrls.has(urlKey) || (discoveredOwnerByUrl.has(urlKey) && discoveredOwnerByUrl.get(urlKey) !== record.id)) {
                summary.skipped += 1;
                bump(summary.rejected, 'duplicate-discovered-url');
                continue;
            }
            seenIds.add(record.id);
            seenUrls.add(urlKey);

            const keys = getProductDeduplicationKeys(record);
            const existing = existingDiscovered.get(record.id);
            const collidesWithCurated = !existing && keys.some((key) => protectedKeys.has(key));
            if (collidesWithCurated) {
                summary.skipped += 1;
                bump(summary.rejected, 'duplicate-of-curated-product');
                continue;
            }

            summary.accepted += 1;
            if (!existing) {
                writes.push({ id: record.id, kind: 'created', data: { ...record, discoveredAt: nowIso, lastFetchedAt: nowIso } });
                continue;
            }

            const merged = mergeDiscoveredRecord(existing, { ...record, lastFetchedAt: nowIso });
            const { lastFetchedAt: _a, ...oldComparable } = existing;
            const { lastFetchedAt: _b, ...newComparable } = merged;
            if (JSON.stringify(oldComparable) === JSON.stringify(newComparable)) {
                writes.push({ id: record.id, kind: 'unchanged', data: { lastFetchedAt: nowIso }, merge: true });
            } else {
                writes.push({ id: record.id, kind: 'updated', data: merged });
            }
        }

        // Counts are recorded only for writes whose batch actually committed. A failed batch is a persistence failure.
        for (const chunk of chunkCatalogueRecords(writes, FIRESTORE_WRITE_BATCH_SIZE)) {
            // Outside the try on purpose: a lost lease must abort the run, not be counted as a persistence failure.
            assertLeaseOwned();
            try {
                const batch = database.batch();
                for (const write of chunk) {
                    batch.set(database.collection('gifts').doc(write.id), write.data, { merge: true });
                }
                await batch.commit();
                for (const write of chunk) summary[write.kind] += 1;
            } catch (err) {
                summary.persistenceFailures += chunk.length;
                summary.errors.push({ query: 'firestore-batch', kind: 'persistence', message: scrubSecrets(err?.message || 'batch commit failed') });
                logger.error(JSON.stringify({ event: 'product_sync_persistence_failed', runId, writes: chunk.length }));
            }
        }
        summary.diagnostics.persistenceFailures = summary.persistenceFailures;

        summary.finishedAt = new Date().toISOString();
        // Any API failure or persistence failure makes the run partial, never a silent success.
        if (summary.status === 'completed' && summary.errors.length > 0) summary.status = 'partial';
        assertLeaseOwned(); // a run that lost its lease must not write the shared last-run status
        logger.info(JSON.stringify({ event: 'product_sync_completed', ...summaryForLog(summary) }));
        await database.collection(SYNC_STATE_COLLECTION).doc('last-run').set(summary, { merge: false });
        return summary;
    } catch (err) {
        const message = scrubSecrets(err?.message || 'Product sync failed.');
        logger.error(JSON.stringify({ event: 'product_sync_failed', runId, message }));
        if (err instanceof LeaseLostError) {
            // Reported as 'failed' so the existing controller and scheduler treat it as a non-success.
            summary.errors.push({ query: 'lease-heartbeat', kind: 'lease-lost', message });
            return { ...summary, status: 'failed', leaseLost: true, reason: message, finishedAt: new Date().toISOString() };
        }
        return { ...summary, status: 'failed', reason: message, finishedAt: new Date().toISOString() };
    } finally {
        try {
            // Stop renewing and wait for any in-flight renewal first, so it can never land after the release.
            if (heartbeat) await heartbeat.stop();
        } finally {
            try {
                if (leaseHeld && database) {
                    await releaseLease(database, runId).catch(() => { });
                }
            } finally {
                activeRunInProcess = false;
            }
        }
    }
}

function summaryForLog(summary) {
    return {
        runId: summary.runId,
        trigger: summary.trigger,
        status: summary.status,
        searchesAttempted: summary.searchesAttempted,
        searchesSucceeded: summary.searchesSucceeded,
        productsDiscovered: summary.productsDiscovered,
        accepted: summary.accepted,
        created: summary.created,
        updated: summary.updated,
        unchanged: summary.unchanged,
        skipped: summary.skipped,
        rejected: summary.rejected,
    };
}

export async function getSyncStatus(db = getDb()) {
    const quota = await db.collection(SYNC_STATE_COLLECTION).doc(QUOTA_DOC).get();
    const serperQuota = await db.collection(SYNC_STATE_COLLECTION).doc(SERPER_QUOTA_DOC).get();
    const last = await db.collection(SYNC_STATE_COLLECTION).doc('last-run').get();
    const today = istDateKey(new Date());
    const data = quota.exists ? quota.data() : {};
    const serperData = serperQuota.exists ? serperQuota.data() : {};
    // Usage from an earlier India day is reported as zero; the rotation cursor carries over.
    const used = data.date === today ? Number(data.searchesUsed || 0) : 0;
    const serperUsed = serperData.date === today ? Number(serperData.searchesUsed || 0) : 0;
    return {
        serpApiConfigured: isSerpApiConfigured(),
        date: today,
        searchesUsedToday: used,
        dailySearchLimit: env.serpApi.dailySearchLimit,
        remainingToday: Math.max(0, env.serpApi.dailySearchLimit - used),
        nextRotationIndex: Number(data.cursor || 0),
        planSize: DISCOVERY_QUERY_PLAN.length,
        serperConfigured: isSerperConfigured(),
        serperSearchesUsedToday: serperUsed,
        serperDailySearchLimit: env.serper.dailySearchLimit,
        serperRemainingToday: Math.max(0, env.serper.dailySearchLimit - serperUsed),
        serperNextRotationIndex: Number(serperData.cursor || 0),
        lastRun: last.exists ? last.data() : null,
    };
}