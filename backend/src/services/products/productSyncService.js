import { randomUUID } from 'node:crypto';
import { env, isSerpApiConfigured } from '../../config/env.js';
import { getDb } from '../../config/firebaseAdmin.js';
import { CURATED_CATALOGUE } from './curatedCatalogueData.js';
import { FIRESTORE_WRITE_BATCH_SIZE, chunkCatalogueRecords, readStoredGiftRecords } from './firestoreCatalogueService.js';
import { getProductDeduplicationKeys } from './productNormalizer.js';
import { DISCOVERY_CATEGORIES, DISCOVERY_QUERY_PLAN } from './productDiscoveryQueries.js';
import { DISCOVERED_SOURCE, buildDiscoveredCandidate, canonicalProductUrl } from './productDiscoveryRecords.js';
import { extractStores, selectApprovedOffer } from './productDetailLookup.js';
import { SerpApiError, scrubSecrets, searchGoogleProductOffers, searchGoogleShopping } from './serpApiClient.js';

export const SYNC_STATE_COLLECTION = 'productSyncState';
export const QUOTA_DOC = 'serpapi-quota';
export const LOCK_DOC = 'sync-lock';
const LOCK_TTL_MS = 20 * 60 * 1000;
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
    try {
        database = db || getDb();
        leaseHeld = await acquireLease(database, runId, now);
        if (!leaseHeld) {
            return { ...summary, status: 'busy', reason: 'Another product sync holds the lock.', finishedAt: new Date().toISOString() };
        }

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
        const reserve = async (advanceCursor, cap = searchCap) => {
            if (unitsThisRun >= cap) return { ok: false, runCapReached: true };
            const reservation = await reserveSearchUnit(database, {
                dailyLimit: dailySearchLimit,
                now,
                advanceCursor,
                queryCount,
            });
            if (reservation.ok) unitsThisRun += 1;
            return reservation;
        };

        while (unitsThisRun < searchCap) {
            const reservation = await reserve(true);
            if (!reservation.ok) {
                if (!reservation.runCapReached) {
                    summary.status = 'quota-exhausted';
                    summary.quota = { date: reservation.date, used: reservation.used, dailyLimit: dailySearchLimit };
                }
                break;
            }

            const entry = queryPlan[reservation.queryIndex];
            summary.queriesRun.push(entry.query);
            summary.searchesAttempted += 1;

            let shoppingResults = null;
            for (let tryNumber = 1; tryNumber <= MAX_ATTEMPTS_PER_QUERY && shoppingResults === null; tryNumber += 1) {
                if (tryNumber > 1) {
                    const retryReservation = await reserve(false);
                    if (!retryReservation.ok) break;
                    summary.searchesAttempted += 1;
                    await sleep(retryDelayMs);
                }
                try {
                    const json = await searchFn(entry.query);
                    shoppingResults = Array.isArray(json?.shopping_results) ? json.shopping_results : [];
                    summary.searchesSucceeded += 1;
                } catch (err) {
                    const kind = err instanceof SerpApiError ? err.kind : 'unexpected';
                    summary.errors.push({ query: entry.query, kind, message: scrubSecrets(err.message) });
                    console.warn(JSON.stringify({ event: 'product_sync_search_failed', runId, query: entry.query, kind }));
                    if (!(err instanceof SerpApiError && err.retryable)) break;
                }
            }

            if (shoppingResults) {
                summary.rawResultsSeen += shoppingResults.length;
                summary.diagnostics.searchResultsReceived += shoppingResults.length;
                for (const item of shoppingResults) {
                    const outcome = buildDiscoveredCandidate(item, entry);
                    if (outcome.record) {
                        summary.diagnostics.directMerchantLinks += 1;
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
            try {
                const identifier = candidate.pageToken ? { pageToken: candidate.pageToken } : { productId: candidate.productId };
                const json = await searchOffersFn(identifier);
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
                const kind = err instanceof SerpApiError ? err.kind : 'unexpected';
                summary.errors.push({ query: candidate.entry.query, kind: `lookup-${kind}`, message: scrubSecrets(err.message) });
                console.warn(JSON.stringify({ event: 'product_sync_lookup_failed', runId, kind }));
            }
        }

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
                console.error(JSON.stringify({ event: 'product_sync_persistence_failed', runId, writes: chunk.length }));
            }
        }
        summary.diagnostics.persistenceFailures = summary.persistenceFailures;

        summary.finishedAt = new Date().toISOString();
        // Any API failure or persistence failure makes the run partial, never a silent success.
        if (summary.status === 'completed' && summary.errors.length > 0) summary.status = 'partial';
        console.info(JSON.stringify({ event: 'product_sync_completed', ...summaryForLog(summary) }));
        await database.collection(SYNC_STATE_COLLECTION).doc('last-run').set(summary, { merge: false });
        return summary;
    } catch (err) {
        const message = scrubSecrets(err?.message || 'Product sync failed.');
        console.error(JSON.stringify({ event: 'product_sync_failed', runId, message }));
        return { ...summary, status: 'failed', reason: message, finishedAt: new Date().toISOString() };
    } finally {
        if (leaseHeld && database) {
            await releaseLease(database, runId).catch(() => { });
        }
        activeRunInProcess = false;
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
    const last = await db.collection(SYNC_STATE_COLLECTION).doc('last-run').get();
    const today = istDateKey(new Date());
    const data = quota.exists ? quota.data() : {};
    const used = data.date === today ? Number(data.searchesUsed || 0) : 0;
    return {
        serpApiConfigured: isSerpApiConfigured(),
        date: today,
        searchesUsedToday: used,
        dailySearchLimit: env.serpApi.dailySearchLimit,
        remainingToday: Math.max(0, env.serpApi.dailySearchLimit - used),
        nextRotationIndex: Number(data.cursor || 0),
        planSize: DISCOVERY_QUERY_PLAN.length,
        lastRun: last.exists ? last.data() : null,
    };
}