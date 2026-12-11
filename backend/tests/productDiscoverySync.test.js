import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { DISCOVERY_QUERY_PLAN, DISCOVERY_CATEGORIES } from '../src/services/products/productDiscoveryQueries.js';
import {
    buildDiscoveredCandidate,
    buildDiscoveredProductId,
    parseInrPrice,
} from '../src/services/products/productDiscoveryRecords.js';
import {
    QUOTA_DOC,
    LOCK_DOC,
    LOCK_TTL_MS,
    LEASE_HEARTBEAT_INTERVAL_MS,
    SYNC_STATE_COLLECTION,
    mergeDiscoveredRecord,
    renewLease,
    runProductDiscoverySync,
    validateDiscoveredRecord,
} from '../src/services/products/productSyncService.js';
import { SerpApiError, scrubSecrets, searchGoogleShopping } from '../src/services/products/serpApiClient.js';
import { normalizeAndFilterProducts, getProductDeduplicationKeys } from '../src/services/products/productNormalizer.js';
import { groupRecommendationsByInterest, scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import { getIntimateClassificationStatus, isTrustedRomantic } from '../src/services/products/trustedGiftClassifications.js';
import { runProductSync } from '../src/controllers/productSyncController.js';
import { AppError } from '../src/utils/apiResponse.js';

const NOW = new Date('2026-12-10T06:00:00Z');
const CAMERA_QUERY = DISCOVERY_QUERY_PLAN.find((entry) => entry.query === 'instant camera gift India');
const NO_SLEEP = async () => { };

// ---------- In-memory Firestore fake (only the operations the sync uses) ----------
function createFakeDb(seedDocs = {}) {
    const store = new Map(Object.entries(seedDocs).map(([path, data]) => [path, structuredClone(data)]));
    const counters = { deletes: 0, sets: 0, deletedPaths: [] };

    const docRef = (path) => ({
        path,
        id: path.split('/').pop(),
        async get() {
            return { exists: store.has(path), data: () => structuredClone(store.get(path)) };
        },
    });
    const applySet = (path, data, options) => {
        counters.sets += 1;
        store.set(path, options?.merge && store.has(path) ? { ...store.get(path), ...structuredClone(data) } : structuredClone(data));
    };
    const applyDelete = (path) => {
        counters.deletes += 1;
        counters.deletedPaths.push(path);
        store.delete(path);
    };

    const db = {
        store,
        counters,
        collection(name) {
            return {
                doc: (id) => {
                    const path = `${name}/${id}`;
                    const ref = docRef(path);
                    return {
                        ...ref,
                        _path: path,
                        async set(data, options) {
                            applySet(path, data, options);
                        },
                    };
                },
            };
        },
        batch() {
            const ops = [];
            return {
                set(ref, data, options) {
                    ops.push(() => applySet(ref._path || ref.path, data, options));
                },
                async commit() {
                    ops.forEach((op) => op());
                },
            };
        },
        async runTransaction(fn) {
            const tx = {
                async get(ref) {
                    const path = ref._path || ref.path;
                    return { exists: store.has(path), data: () => structuredClone(store.get(path)) };
                },
                set(ref, data, options) {
                    applySet(ref._path || ref.path, data, options);
                },
                delete(ref) {
                    applyDelete(ref._path || ref.path);
                },
            };
            return fn(tx);
        },
    };
    return db;
}

function stateDoc(db, id) {
    return db.store.get(`${SYNC_STATE_COLLECTION}/${id}`);
}

// ---------- Fixtures ----------
function shoppingItem(overrides = {}) {
    return {
        position: 1,
        title: 'Fujifilm Instax Mini 12 Instant Camera',
        link: 'https://www.amazon.in/dp/B0INSTAX12',
        product_id: '11111',
        extracted_price: 6999,
        price: '₹6,999',
        source: 'Amazon.in',
        rating: 4.6,
        reviews: 540,
        thumbnail: 'https://encrypted-tbn0.gstatic.com/images?q=instax',
        ...overrides,
    };
}

function serpResponse(items) {
    return { shopping_results: items };
}

function searchReturning(...responses) {
    const queue = [...responses];
    const calls = [];
    const fn = async (query) => {
        calls.push(query);
        const next = queue.shift();
        if (next instanceof Error) throw next;
        return next ?? serpResponse([]);
    };
    fn.calls = calls;
    return fn;
}

const baseOptions = (db, overrides = {}) => ({
    db,
    now: NOW,
    dailySearchLimit: 4,
    maxSearchesPerRun: 4,
    apiKeyConfigured: true,
    readExistingRecords: async () => [...db.store.entries()]
        .filter(([path]) => path.startsWith('gifts/'))
        .map(([path, data]) => ({ ...data, id: path.split('/')[1] })),
    sleep: NO_SLEEP,
    retryDelayMs: 0,
    staticProducts: CURATED_CATALOGUE,
    queryPlan: [CAMERA_QUERY],
    maxLookupsPerRun: 0,
    ...overrides,
});

// ---------- SerpApi parsing ----------
test('parses a valid Google Shopping result into a discovered INR product with stable identity', () => {
    const outcome = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    assert.equal(outcome.rejected, undefined);
    const { record } = outcome;
    assert.equal(record.title, 'Fujifilm Instax Mini 12 Instant Camera');
    assert.equal(record.price, 6999);
    assert.equal(record.currency, 'INR');
    assert.equal(record.priceStatus, 'indicative');
    assert.equal(record.merchant, 'Amazon');
    assert.equal(record.productUrl, 'https://www.amazon.in/dp/B0INSTAX12');
    assert.equal(record.source, 'serpapi-google-shopping');
    assert.equal(record.isDiscovered, true);
    assert.equal(record.searchQuery, CAMERA_QUERY.query);
    assert.equal(record.rating, 4.6);
    assert.equal(record.reviewCount, 540);
    assert.equal(record.lastVerifiedAt, null, 'fetched prices are never marked verified');
    assert.equal(record.id, buildDiscoveredProductId({ sourceProductId: '11111', merchant: 'Amazon', productUrl: record.productUrl }));
});

test('stable ID is deterministic and changes when the merchant URL changes', () => {
    const first = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY).record.id;
    const again = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY).record.id;
    const otherUrl = buildDiscoveredCandidate(
        shoppingItem({ link: 'https://www.flipkart.com/instax-mini-12/p/itm123' }),
        CAMERA_QUERY
    ).record.id;
    assert.equal(first, again);
    assert.notEqual(first, otherUrl);
    assert.match(first, /^serpapi-[a-f0-9]{24}$/);
});

test('missing optional fields stay null and no values are invented', () => {
    const { record } = buildDiscoveredCandidate(
        shoppingItem({ rating: undefined, reviews: undefined, thumbnail: undefined, product_id: undefined }),
        CAMERA_QUERY
    );
    assert.equal(record.rating, null);
    assert.equal(record.reviewCount, null);
    assert.equal(record.imageUrl, null);
    assert.equal(record.imageType, 'placeholder');
    assert.equal(record.sourceProductId, null);
    assert.equal(record.description, '', 'no description is fabricated when SerpApi supplies none');
});

test('rejects results with a missing or empty title', () => {
    assert.equal(buildDiscoveredCandidate(shoppingItem({ title: undefined }), CAMERA_QUERY).rejected, 'missing-title');
    assert.equal(buildDiscoveredCandidate(shoppingItem({ title: '   ' }), CAMERA_QUERY).rejected, 'missing-title');
});

test('rejects malformed result entries without crashing', () => {
    assert.equal(buildDiscoveredCandidate(null, CAMERA_QUERY).rejected, 'malformed-result');
    assert.equal(buildDiscoveredCandidate('not-an-object', CAMERA_QUERY).rejected, 'malformed-result');
});

test('rejects invalid, missing and non-INR prices', () => {
    const reason = (item) => buildDiscoveredCandidate(item, CAMERA_QUERY).rejected;
    assert.equal(reason(shoppingItem({ extracted_price: undefined })), 'invalid-or-unverified-inr-price');
    assert.equal(reason(shoppingItem({ extracted_price: 0 })), 'invalid-or-unverified-inr-price');
    assert.equal(reason(shoppingItem({ extracted_price: -50 })), 'invalid-or-unverified-inr-price');
    assert.equal(reason(shoppingItem({ extracted_price: NaN })), 'invalid-or-unverified-inr-price');
    assert.equal(reason(shoppingItem({ price: '$49.99', extracted_price: 49.99 })), 'invalid-or-unverified-inr-price');
});

test('parseInrPrice accepts explicit INR markers only', () => {
    assert.equal(parseInrPrice({ extracted_price: 500, price: '₹500' }), 500);
    assert.equal(parseInrPrice({ extracted_price: 500, price: 'Rs. 500' }), 500);
    assert.equal(parseInrPrice({ extracted_price: 500, price: 'INR 500' }), 500);
    assert.equal(parseInrPrice({ extracted_price: 500, price: '€500' }), null);
    assert.equal(parseInrPrice({ extracted_price: 500 }), null, 'unlabelled currency is not trusted');
});

test('rejects results that have no direct merchant link (Google shopping pages are not merchant links)', () => {
    const googleOnly = shoppingItem({
        link: undefined,
        product_link: 'https://www.google.com/shopping/product/2022324658094041775?gl=in',
    });
    assert.equal(buildDiscoveredCandidate(googleOnly, CAMERA_QUERY).rejected, 'no-direct-merchant-link');
});

test('rejects non-HTTPS, search-page and non-allowlisted merchant URLs', () => {
    const reason = (link) => buildDiscoveredCandidate(shoppingItem({ link }), CAMERA_QUERY).rejected;
    assert.equal(reason('http://www.amazon.in/dp/B0INSTAX12'), 'no-direct-merchant-link');
    assert.equal(reason('https://www.amazon.in/s?k=camera'), 'no-direct-merchant-link');
    assert.equal(reason('https://www.unknown-shop.example/product/1'), 'no-direct-merchant-link');
});

test('rejects products unrelated to the query and second-hand or refurbished items', () => {
    assert.equal(
        buildDiscoveredCandidate(shoppingItem({ title: 'Stainless Steel Kitchen Sink' }), CAMERA_QUERY).rejected,
        'irrelevant-to-query'
    );
    assert.equal(
        buildDiscoveredCandidate(shoppingItem({ title: 'Refurbished Instax Camera' }), CAMERA_QUERY).rejected,
        'second-hand-or-blocked'
    );
    assert.equal(
        buildDiscoveredCandidate(shoppingItem({ second_hand_condition: 'Used' }), CAMERA_QUERY).rejected,
        'second-hand-or-blocked'
    );
});

test('non-https thumbnails are dropped rather than stored', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem({ thumbnail: 'http://insecure.example/a.jpg' }), CAMERA_QUERY);
    assert.equal(record.imageUrl, null);
});

// ---------- Categorisation and validation ----------
test('categorisation uses approved primary categories and never invents relationship or occasion tags', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    assert.equal(record.category, 'Photography');
    assert.deepEqual(record.interests, ['Photography']);
    assert.ok(DISCOVERY_CATEGORIES.includes(record.interests[0]));
    assert.deepEqual(record.relationshipTags, []);
    assert.deepEqual(record.occasionTags, []);
    assert.deepEqual(record.personalityTags, []);
    assert.deepEqual(record.giftingIntentTags, []);
    assert.deepEqual(record.genderTags, []);
});

test('every planned query targets an approved category and has relevance terms', () => {
    for (const entry of DISCOVERY_QUERY_PLAN) {
        assert.ok(DISCOVERY_CATEGORIES.includes(entry.category), entry.category);
        assert.ok(entry.requiredTerms.length > 0, entry.query);
    }
});

test('validateDiscoveredRecord accepts a good record and flags bad ones', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    assert.deepEqual(validateDiscoveredRecord(record), []);
    assert.ok(validateDiscoveredRecord({ ...record, priceStatus: 'verified' }).includes('priceStatus'));
    assert.ok(validateDiscoveredRecord({ ...record, price: 0 }).includes('price'));
    assert.ok(validateDiscoveredRecord({ ...record, currency: 'USD' }).includes('currency'));
});

// ---------- Normalizer and matching-engine compatibility ----------
test('discovered records pass the existing normalizer and budget filter', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    const withinBudget = normalizeAndFilterProducts([record], 10000);
    assert.equal(withinBudget.length, 1);
    assert.equal(withinBudget[0].merchant, 'Amazon');
    assert.equal(normalizeAndFilterProducts([record], 5000).length, 0, 'over-budget items are excluded');
});

const BIRTHDAY_FRIEND_PREFERENCES = {
    ageGroup: 'young_adults',
    age: 25,
    gender: 'Male',
    relationship: 'Friend',
    occasion: 'Birthday',
    interests: ['Photography'],
    personality: [],
    minBudget: 1000,
    maxBudget: 10000,
};

test('a discovered product with justified occasion and relationship tags is scored and grouped by the existing engine', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    // Tags added only after review; the sync itself never assigns them.
    const reviewed = { ...record, occasionTags: ['Birthday'], relationshipTags: ['Friend'] };
    const ranked = scoreAndRankProducts([reviewed], BIRTHDAY_FRIEND_PREFERENCES);
    assert.ok(ranked.some((item) => item.id === record.id), 'reviewed discovered product is scored');
    const groups = groupRecommendationsByInterest(ranked, BIRTHDAY_FRIEND_PREFERENCES, 6);
    assert.ok(groups.find((group) => group.interest === 'Photography').items.some((item) => item.id === record.id));
});

test('an untagged discovered product is held back by the existing context gate for occasion requests (by design)', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    assert.deepEqual(record.occasionTags, []);
    const ranked = scoreAndRankProducts([record], BIRTHDAY_FRIEND_PREFERENCES);
    assert.equal(ranked.length, 0, 'no gifting-context evidence, so it is not recommended for this occasion');
});

test('discovered products never gain romantic or intimate classification', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem({ title: 'Romantic Couple Instax Camera for Valentine' }), CAMERA_QUERY);
    assert.equal(isTrustedRomantic(record), false);
    assert.equal(getIntimateClassificationStatus(record), 'not-intimate');
});

// ---------- Merge rules ----------
test('mergeDiscoveredRecord lets fresh values win but never erases data with null or empty fields', () => {
    const existing = { id: 'x', title: 'Old', price: 100, rating: 4.2, imageUrl: 'https://a.example/i.jpg', interests: ['Photography'] };
    const merged = mergeDiscoveredRecord(existing, { title: 'New', price: 120, rating: null, imageUrl: null, interests: [] });
    assert.equal(merged.title, 'New');
    assert.equal(merged.price, 120);
    assert.equal(merged.rating, 4.2);
    assert.equal(merged.imageUrl, 'https://a.example/i.jpg');
    assert.deepEqual(merged.interests, ['Photography']);
});

// ---------- Sync: upsert, duplicates, curated protection, no deletes ----------
test('a sync creates accepted products in gifts, records source metadata and timestamps, and tracks counts', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([shoppingItem(), shoppingItem({ title: 'Irrelevant Kettle', link: 'https://www.amazon.in/dp/KETTLE' })])),
        maxSearchesPerRun: 1,
    }));

    assert.equal(summary.status, 'completed');
    assert.equal(summary.searchesAttempted, 1);
    assert.equal(summary.created, 1);
    assert.equal(summary.accepted, 1);
    assert.equal(summary.rejected['irrelevant-to-query'], 1);

    const saved = [...db.store.entries()].find(([path]) => path.startsWith('gifts/serpapi-'));
    assert.ok(saved, 'product saved to gifts');
    const [, data] = saved;
    assert.equal(data.source, 'serpapi-google-shopping');
    assert.equal(data.priceStatus, 'indicative');
    assert.equal(data.discoveredAt, NOW.toISOString());
    assert.equal(data.lastFetchedAt, NOW.toISOString());
});

test('a second sync updates a discovered product with fresh information and keeps prior values when fields go missing', async () => {
    const db = createFakeDb();
    await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([shoppingItem()])),
        maxSearchesPerRun: 1,
    }));
    const id = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY).record.id;

    const later = new Date('2026-12-11T06:00:00Z');
    const summary = await runProductDiscoverySync(baseOptions(db, {
        now: later,
        searchFn: searchReturning(serpResponse([shoppingItem({ extracted_price: 6499, price: '₹6,499', rating: undefined, thumbnail: undefined })])),
        maxSearchesPerRun: 1,
    }));

    assert.equal(summary.updated, 1);
    const data = db.store.get(`gifts/${id}`);
    assert.equal(data.price, 6499, 'fresh price applied');
    assert.equal(data.rating, 4.6, 'missing rating did not erase previous value');
    assert.equal(data.discoveredAt, NOW.toISOString(), 'discovery timestamp preserved');
    assert.equal(data.lastFetchedAt, later.toISOString());
});

test('an unchanged product is counted as unchanged, not updated', async () => {
    const db = createFakeDb();
    await runProductDiscoverySync(baseOptions(db, { searchFn: searchReturning(serpResponse([shoppingItem()])), maxSearchesPerRun: 1 }));
    const summary = await runProductDiscoverySync(baseOptions(db, {
        now: new Date('2026-12-11T06:00:00Z'),
        searchFn: searchReturning(serpResponse([shoppingItem()])),
        maxSearchesPerRun: 1,
    }));
    assert.equal(summary.unchanged, 1);
    assert.equal(summary.updated, 0);
});

test('duplicate results within one run are saved once', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([shoppingItem(), shoppingItem()])),
        maxSearchesPerRun: 1,
    }));
    assert.equal(summary.created, 1);
    assert.equal(summary.skipped, 1);
    assert.equal([...db.store.keys()].filter((path) => path.startsWith('gifts/')).length, 1);
});

test('a discovered product duplicating a curated product is skipped and the curated product is untouched', async () => {
    const curated = CURATED_CATALOGUE.find((product) => product.productUrl);
    const db = createFakeDb({ [`gifts/${curated.id}`]: { ...curated, source: 'curated-catalogue' } });
    const duplicateItem = shoppingItem({
        title: 'Photo album duplicate',
        link: curated.productUrl,
        product_id: 'dup-1',
        extracted_price: 999,
        price: '₹999',
    });
    const summary = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([duplicateItem])),
        maxSearchesPerRun: 1,
        queryPlan: [{ ...CAMERA_QUERY, category: 'Photography', requiredTerms: ['duplicate', 'photo'] }],
    }));

    assert.equal(summary.created, 0);
    assert.equal(summary.skipped, 1);
    assert.equal(db.store.get(`gifts/${curated.id}`).title, curated.title, 'curated product unchanged');
});

test('a sync never deletes existing products', async () => {
    const db = createFakeDb({ 'gifts/curated-existing': { id: 'curated-existing', title: 'Keep me', source: 'curated-catalogue' } });
    await runProductDiscoverySync(baseOptions(db, { searchFn: searchReturning(serpResponse([shoppingItem()])), maxSearchesPerRun: 1 }));
    assert.deepEqual(
        db.counters.deletedPaths.filter((path) => path.startsWith('gifts/')),
        [],
        'no product documents are ever deleted'
    );
    assert.ok(db.counters.deletedPaths.every((path) => path.endsWith(`/${LOCK_DOC}`)), 'the only delete is the sync lock release');
    assert.ok(db.store.has('gifts/curated-existing'));
});

// ---------- API failure handling ----------
test('a timeout is recorded, the run completes as partial, and the lock is released', async () => {
    const db = createFakeDb();
    const timeout = new SerpApiError('timeout', 'SerpApi request timed out.', { retryable: false });
    const summary = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(timeout, serpResponse([shoppingItem()])),
        maxSearchesPerRun: 2,
    }));
    assert.equal(summary.errors.length, 1);
    assert.equal(summary.errors[0].kind, 'timeout');
    assert.equal(summary.status, 'partial');
    assert.equal(summary.created, 1, 'the second query still ran and was saved');
    assert.equal(db.store.has(`${SYNC_STATE_COLLECTION}/${LOCK_DOC}`), false, 'lock released after run');
});

test('a retryable rate-limit is retried once and counts toward the run cap', async () => {
    const db = createFakeDb();
    const rateLimited = new SerpApiError('rate_limited', 'SerpApi rate limit reached.', { status: 429, retryable: true });
    const fn = searchReturning(rateLimited, serpResponse([shoppingItem()]));
    const summary = await runProductDiscoverySync(baseOptions(db, { searchFn: fn, maxSearchesPerRun: 2 }));
    assert.equal(summary.searchesAttempted, 2);
    assert.equal(summary.searchesSucceeded, 1);
    assert.equal(summary.created, 1);
    assert.equal(fn.calls.length, 2);
});

test('retries cannot push a run past the per-run search cap', async () => {
    const db = createFakeDb();
    const rateLimited = new SerpApiError('rate_limited', 'SerpApi rate limit reached.', { status: 429, retryable: true });
    const fn = searchReturning(rateLimited, rateLimited, rateLimited, rateLimited);
    const summary = await runProductDiscoverySync(baseOptions(db, { searchFn: fn, maxSearchesPerRun: 1 }));
    assert.equal(fn.calls.length, 1, 'only one unit was available, so no retry happened');
    assert.equal(summary.searchesAttempted, 1);
});

test('a missing SERPAPI key skips the sync without contacting SerpApi', async () => {
    const db = createFakeDb();
    const fn = searchReturning(serpResponse([shoppingItem()]));
    const summary = await runProductDiscoverySync(baseOptions(db, { searchFn: fn, apiKeyConfigured: false }));
    assert.equal(summary.status, 'skipped');
    assert.equal(fn.calls.length, 0);
});

test('error messages and summaries never expose the API key', async () => {
    const fakeKey = 'test-secret-key-123';
    const leaky = new Error(`request to https://serpapi.com/search.json?api_key=${fakeKey} failed`);
    assert.equal(scrubSecrets(leaky.message, fakeKey).includes(fakeKey), false);

    const db = createFakeDb();
    const summary = await runProductDiscoverySync(baseOptions(db, {
        searchFn: async () => { throw new SerpApiError('network', scrubSecrets(leaky.message, fakeKey), { retryable: false }); },
        maxSearchesPerRun: 1,
    }));
    assert.equal(JSON.stringify(summary).includes(fakeKey), false);
});

test('searchGoogleShopping sends India, English and INR parameters and surfaces HTTP errors safely', async () => {
    const seen = [];
    const okFetch = async (url) => {
        seen.push(url);
        return { ok: true, status: 200, json: async () => ({ shopping_results: [] }) };
    };
    await searchGoogleShopping('test query', { apiKey: 'k-abc', fetchImpl: okFetch });
    const url = new URL(seen[0]);
    assert.equal(url.searchParams.get('engine'), 'google_shopping');
    assert.equal(url.searchParams.get('gl'), 'in');
    assert.equal(url.searchParams.get('hl'), 'en');
    assert.equal(url.searchParams.get('currency'), 'INR');
    assert.equal(url.searchParams.get('api_key'), 'k-abc');

    const limited = async () => ({ ok: false, status: 429, json: async () => ({}) });
    await assert.rejects(
        () => searchGoogleShopping('q', { apiKey: 'k', fetchImpl: limited }),
        (err) => err instanceof SerpApiError && err.kind === 'rate_limited' && err.retryable === true
    );

    const serverError = async () => ({ ok: false, status: 503, json: async () => ({}) });
    await assert.rejects(
        () => searchGoogleShopping('q', { apiKey: 'k', fetchImpl: serverError }),
        (err) => err.retryable === true
    );

    const badRequest = async () => ({ ok: false, status: 400, json: async () => ({}) });
    await assert.rejects(
        () => searchGoogleShopping('q', { apiKey: 'k', fetchImpl: badRequest }),
        (err) => err.retryable === false
    );
});

test('a network failure from fetch is reported as a retryable error without the key in the message', async () => {
    const boom = async () => { throw new TypeError('fetch failed for api_key=k-secret'); };
    await assert.rejects(
        () => searchGoogleShopping('q', { apiKey: 'k-secret', fetchImpl: boom }),
        (err) => err.kind === 'network' && err.retryable === true && !err.message.includes('k-secret')
    );
});

// ---------- Quota and rotation ----------
test('the daily search limit is enforced across separate runs', async () => {
    const db = createFakeDb();
    const first = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([]), serpResponse([]), serpResponse([])),
        dailySearchLimit: 3,
        maxSearchesPerRun: 2,
    }));
    assert.equal(first.searchesAttempted, 2);

    const second = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([]), serpResponse([])),
        dailySearchLimit: 3,
        maxSearchesPerRun: 4,
    }));
    assert.equal(second.searchesAttempted, 1, 'only one unit remained today');
    assert.equal(second.status, 'quota-exhausted');

    const third = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([])),
        dailySearchLimit: 3,
        maxSearchesPerRun: 4,
    }));
    assert.equal(third.searchesAttempted, 0);
    assert.equal(third.status, 'quota-exhausted');
    assert.equal(stateDoc(db, QUOTA_DOC).searchesUsed, 3);
});

test('the quota resets on the next Indian calendar day', async () => {
    const db = createFakeDb();
    await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([]), serpResponse([])),
        dailySearchLimit: 2,
        maxSearchesPerRun: 2,
    }));
    const nextDay = new Date('2026-12-11T06:00:00Z');
    const summary = await runProductDiscoverySync(baseOptions(db, {
        now: nextDay,
        searchFn: searchReturning(serpResponse([])),
        dailySearchLimit: 2,
        maxSearchesPerRun: 2,
    }));
    assert.equal(summary.searchesAttempted, 2, 'the full daily allowance is available again');
    assert.equal(summary.status, 'completed');
});

test('rotation advances through the plan across runs so every category is eventually covered', async () => {
    const db = createFakeDb();
    const fn = searchReturning(...Array.from({ length: 4 }, () => serpResponse([])), ...Array.from({ length: 4 }, () => serpResponse([])));
    const fullPlan = { queryPlan: DISCOVERY_QUERY_PLAN };
    const first = await runProductDiscoverySync(baseOptions(db, { ...fullPlan, searchFn: fn, maxSearchesPerRun: 4, dailySearchLimit: 100 }));
    const second = await runProductDiscoverySync(baseOptions(db, {
        ...fullPlan,
        now: new Date('2026-12-11T06:00:00Z'),
        searchFn: fn,
        maxSearchesPerRun: 4,
        dailySearchLimit: 100,
    }));
    assert.equal(first.queriesRun.length, 4);
    assert.equal(second.queriesRun.length, 4);
    assert.equal(new Set([...first.queriesRun, ...second.queriesRun]).size, 8, 'no query repeated across the two runs');
});

// ---------- Overlap prevention ----------
test('an overlapping run in the same process is refused with busy and does not consume quota', async () => {
    const db = createFakeDb();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const slow = async () => { await gate; return serpResponse([]); };

    const running = runProductDiscoverySync(baseOptions(db, { searchFn: slow, maxSearchesPerRun: 1 }));
    const overlapping = await runProductDiscoverySync(baseOptions(db, { searchFn: searchReturning(serpResponse([])), maxSearchesPerRun: 1 }));
    assert.equal(overlapping.status, 'busy');

    release();
    const first = await running;
    assert.equal(first.status, 'completed');
    assert.equal(stateDoc(db, QUOTA_DOC).searchesUsed, 1);
});

test('a live Firestore lease held by another run causes busy and is left intact', async () => {
    const future = new Date(NOW.getTime() + 5 * 60 * 1000).toISOString();
    const db = createFakeDb({ [`${SYNC_STATE_COLLECTION}/${LOCK_DOC}`]: { runId: 'other-run', expiresAt: future } });
    const fn = searchReturning(serpResponse([shoppingItem()]));
    // The seeded lease is live relative to the fixed NOW, so the lease clock must agree with that fixture.
    const summary = await runProductDiscoverySync(baseOptions(db, { searchFn: fn, maxSearchesPerRun: 1, leaseClock: () => NOW.getTime() }));
    assert.equal(summary.status, 'busy');
    assert.equal(fn.calls.length, 0);
    assert.equal(stateDoc(db, LOCK_DOC).runId, 'other-run', 'the other holder keeps its lock');
});

test('an expired lease is taken over', async () => {
    const past = new Date(NOW.getTime() - 60 * 1000).toISOString();
    const db = createFakeDb({ [`${SYNC_STATE_COLLECTION}/${LOCK_DOC}`]: { runId: 'stale-run', expiresAt: past } });
    const summary = await runProductDiscoverySync(baseOptions(db, {
        searchFn: searchReturning(serpResponse([])),
        maxSearchesPerRun: 1,
    }));
    assert.equal(summary.status, 'completed');
});

// ---------- Secured endpoint ----------
function fakeRes() {
    return {
        statusCode: null,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
    };
}

test('the sync endpoint refuses requests without a valid secret', async () => {
    const originalSecret = env.productSyncSecret;
    env.productSyncSecret = 'expected-secret-value';
    try {
        await assert.rejects(
            () => runProductSync({ headers: {} }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 401
        );
        await assert.rejects(
            () => runProductSync({ headers: { 'x-product-sync-secret': 'wrong-value-xxxxx' } }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 401
        );
    } finally {
        env.productSyncSecret = originalSecret;
    }
});

test('the sync endpoint refuses to run when PRODUCT_SYNC_SECRET is not configured', async () => {
    const originalSecret = env.productSyncSecret;
    env.productSyncSecret = '';
    try {
        await assert.rejects(
            () => runProductSync({ headers: { 'x-product-sync-secret': 'anything' } }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 503
        );
    } finally {
        env.productSyncSecret = originalSecret;
    }
});

test('deduplication keys for discovered products use the merchant and URL identity', () => {
    const { record } = buildDiscoveredCandidate(shoppingItem(), CAMERA_QUERY);
    const keys = getProductDeduplicationKeys(record);
    assert.ok(keys.some((key) => key === 'url:www.amazon.in/dp/b0instax12'));
});

// ---------- Lease renewal and heartbeat ----------
// Heartbeat timing never uses the fixed quota `now`. Tests inject a manual clock and a manual interval
// scheduler, so no test waits for real time and every "5 minutes" is advanced by hand.
const LOCK_PATH = `${SYNC_STATE_COLLECTION}/${LOCK_DOC}`;
const MINUTE_MS = 60 * 1000;
const settle = () => new Promise((resolve) => setImmediate(resolve));
const isoAt = (ms) => new Date(ms).toISOString();

function createManualTimers() {
    const intervals = new Map();
    let nextId = 1;
    const timers = {
        created: 0,
        setInterval(fn, ms) {
            const id = nextId;
            nextId += 1;
            timers.created += 1;
            intervals.set(id, { fn, ms });
            return id;
        },
        clearInterval(id) { intervals.delete(id); },
        active: () => intervals.size,
        intervalLengths: () => [...intervals.values()].map((entry) => entry.ms),
        fire() { for (const entry of [...intervals.values()]) entry.fn(); },
    };
    return timers;
}

/** Lease clock and scheduler that start at the same instant as the fixed quota date NOW. */
function createLeaseHarness() {
    let current = NOW.getTime();
    const clock = () => current;
    clock.advance = (ms) => { current += ms; };
    const timers = createManualTimers();
    return {
        clock,
        timers,
        options: { leaseClock: clock, heartbeatTimers: timers },
        /** Moves the lease clock forward, fires the heartbeat once and lets the renewal finish. */
        async beat(ms = 6 * MINUTE_MS) {
            clock.advance(ms);
            timers.fire();
            await settle();
        },
    };
}

function takeOverLock(db, lease, runId = 'other-run') {
    db.store.set(LOCK_PATH, { runId, acquiredAt: isoAt(lease.clock()), expiresAt: isoAt(lease.clock() + LOCK_TTL_MS) });
}

const giftKeys = (db) => [...db.store.keys()].filter((key) => key.startsWith('gifts/'));

function leaseSeed(overrides = {}) {
    return {
        runId: 'run-a',
        acquiredAt: isoAt(NOW.getTime() - MINUTE_MS),
        expiresAt: isoAt(NOW.getTime() + 5 * MINUTE_MS),
        ...overrides,
    };
}

test('renewLease extends a valid lease by the full TTL and preserves existing lock metadata', async () => {
    const seed = leaseSeed({ trigger: 'scheduled' });
    const db = createFakeDb({ [LOCK_PATH]: seed });
    const result = await renewLease(db, 'run-a', NOW.getTime());
    assert.equal(result.ok, true);
    const stored = stateDoc(db, LOCK_DOC);
    assert.equal(stored.expiresAt, isoAt(NOW.getTime() + LOCK_TTL_MS));
    assert.equal(result.expiresAt, stored.expiresAt);
    assert.ok(Date.parse(stored.expiresAt) > Date.parse(seed.expiresAt), 'expiry moved forward');
    assert.equal(stored.runId, 'run-a');
    assert.equal(stored.acquiredAt, seed.acquiredAt, 'acquiredAt is preserved');
    assert.equal(stored.trigger, 'scheduled', 'unknown lock metadata is preserved');
});

test('renewLease refuses an expired lease and leaves it untouched', async () => {
    for (const expiresAt of [isoAt(NOW.getTime() - 1), isoAt(NOW.getTime())]) {
        const seed = leaseSeed({ expiresAt });
        const db = createFakeDb({ [LOCK_PATH]: seed });
        const result = await renewLease(db, 'run-a', NOW.getTime());
        assert.deepEqual(result, { ok: false, reason: 'expired' });
        assert.deepEqual(stateDoc(db, LOCK_DOC), seed, 'an expired lease is never revived');
        assert.equal(db.counters.sets, 0);
    }
});

test('renewLease never renews a lease owned by another run, or a missing or malformed lease', async () => {
    const other = leaseSeed({ runId: 'other-run' });
    const db = createFakeDb({ [LOCK_PATH]: other });
    assert.deepEqual(await renewLease(db, 'run-a', NOW.getTime()), { ok: false, reason: 'owner-mismatch' });
    assert.deepEqual(stateDoc(db, LOCK_DOC), other, 'the other run keeps its lease unchanged');

    const empty = createFakeDb();
    assert.deepEqual(await renewLease(empty, 'run-a', NOW.getTime()), { ok: false, reason: 'missing' });
    assert.equal(empty.store.has(LOCK_PATH), false, 'renewal never creates a lock');

    const malformed = createFakeDb({ [LOCK_PATH]: leaseSeed({ expiresAt: 'not-a-date' }) });
    assert.deepEqual(await renewLease(malformed, 'run-a', NOW.getTime()), { ok: false, reason: 'invalid-expiry' });
});

test('a running sync renews its lease through the heartbeat using the lease clock, not the quota date', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const seen = {};
    const searchFn = async () => {
        seen.activeTimers = lease.timers.active();
        seen.intervals = lease.timers.intervalLengths();
        seen.before = { ...stateDoc(db, LOCK_DOC) };
        await lease.beat(6 * MINUTE_MS);
        seen.after = { ...stateDoc(db, LOCK_DOC) };
        return serpResponse([]);
    };
    const summary = await runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn, maxSearchesPerRun: 1 }));

    assert.equal(summary.status, 'completed');
    assert.equal(seen.activeTimers, 1, 'one heartbeat timer runs while the sync works');
    assert.deepEqual(seen.intervals, [5 * MINUTE_MS], 'the safe production default is five minutes');
    assert.equal(LEASE_HEARTBEAT_INTERVAL_MS, 5 * MINUTE_MS);
    assert.equal(seen.before.expiresAt, isoAt(NOW.getTime() + LOCK_TTL_MS));
    assert.equal(seen.after.expiresAt, isoAt(NOW.getTime() + 6 * MINUTE_MS + LOCK_TTL_MS), 'extended from the lease clock');
    assert.equal(seen.after.runId, summary.runId);
    assert.equal(seen.after.acquiredAt, seen.before.acquiredAt, 'acquiredAt is preserved by renewals');
});

test('initial lease acquisition persists acquiredAt and expiresAt from the lease clock, not the quota now', async () => {
    const db = createFakeDb();
    const timers = createManualTimers();
    // Deliberately far from the quota date NOW, so using the wrong clock cannot go unnoticed.
    const leaseStartMs = Date.parse('2027-03-01T12:00:00.000Z');
    const leaseClock = () => leaseStartMs;
    assert.notEqual(leaseStartMs, NOW.getTime());

    let lockDuringRun;
    const searchFn = async () => {
        lockDuringRun = { ...stateDoc(db, LOCK_DOC) }; // the lock is released when the sync finishes
        return serpResponse([]);
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        leaseClock, heartbeatTimers: timers, searchFn, maxSearchesPerRun: 1,
    }));

    assert.equal(summary.status, 'completed');
    assert.ok(lockDuringRun, 'the lock existed while the search provider callback was running');
    assert.equal(lockDuringRun.runId, summary.runId);
    assert.equal(lockDuringRun.acquiredAt, isoAt(leaseStartMs), 'acquiredAt comes from the lease clock');
    assert.equal(lockDuringRun.expiresAt, isoAt(leaseStartMs + LOCK_TTL_MS), 'expiresAt comes from the lease clock');
    assert.notEqual(lockDuringRun.acquiredAt, NOW.toISOString(), 'the quota now is not used for the lease');

    // Quota date behaviour is unchanged: it still follows `now`.
    const quota = stateDoc(db, QUOTA_DOC);
    assert.equal(quota.date, '2026-12-10');
    assert.equal(quota.updatedAt, NOW.toISOString());
    assert.equal(summary.startedAt, NOW.toISOString());
});

test('a long run outlives the original lease TTL because the heartbeat keeps renewing it', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    let lastExpiry;
    const searchFn = async () => {
        await lease.beat(6 * MINUTE_MS);
        lastExpiry = Date.parse(stateDoc(db, LOCK_DOC).expiresAt);
        return serpResponse([shoppingItem()]);
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options, searchFn, maxSearchesPerRun: 5, dailySearchLimit: 5,
    }));
    assert.equal(summary.status, 'completed');
    assert.equal(summary.searchesSucceeded, 5);
    assert.ok(lease.clock() > NOW.getTime() + LOCK_TTL_MS, 'the run lasted longer than the original TTL');
    assert.ok(lastExpiry > lease.clock(), 'the lease was still live at the end');
    assert.equal(summary.created, 1);
});

test('overlapping heartbeat ticks never start a second renewal while one is in flight', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const original = db.runTransaction.bind(db);
    let calls = 0;
    let armGate = false;
    let openGate;
    const gate = new Promise((resolve) => { openGate = resolve; });
    db.runTransaction = async (fn) => {
        calls += 1;
        if (armGate) { armGate = false; await gate; }
        return original(fn);
    };
    const counts = {};
    const searchFn = async () => {
        armGate = true;
        lease.timers.fire();
        await settle();
        counts.afterFirst = calls;
        lease.timers.fire();
        lease.timers.fire();
        await settle();
        counts.afterMore = calls;
        openGate();
        await settle();
        return serpResponse([]);
    };
    const summary = await runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn, maxSearchesPerRun: 1 }));
    assert.equal(counts.afterMore, counts.afterFirst, 'extra ticks were skipped while the renewal was running');
    assert.equal(summary.status, 'completed');
});

test('when another run replaces the lock, the sync stops before processing or any later write', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const searchFn = searchReturning(serpResponse([shoppingItem()]), serpResponse([shoppingItem()]));
    const wrapped = async (query) => {
        const response = await searchFn(query);
        takeOverLock(db, lease); // another instance acquires the lock while this request is in flight
        await lease.beat(MINUTE_MS);
        return response;
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options, searchFn: wrapped, maxSearchesPerRun: 2, dailySearchLimit: 4,
    }));

    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.match(summary.reason, /lease lost/i);
    assert.ok(summary.errors.some((entry) => entry.kind === 'lease-lost'));
    assert.equal(searchFn.calls.length, 1, 'no second search was started');
    assert.equal(summary.created, 0);
    assert.deepEqual(giftKeys(db), [], 'no product was persisted');
    assert.equal(stateDoc(db, 'last-run'), undefined, 'the shared last-run status was not written');
    assert.equal(stateDoc(db, QUOTA_DOC).searchesUsed, 1, 'no further quota was spent');
    assert.equal(stateDoc(db, LOCK_DOC).runId, 'other-run', 'the new owner keeps its lock and the old run does not release it');
    assert.equal(lease.timers.active(), 0, 'the heartbeat is stopped after the lease is lost');
});

test('a lease lost during a product-detail lookup stops the run before the result is used', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const searchFn = async () => serpResponse([shoppingItem({
        link: undefined,
        product_id: '16914877625280977865',
        product_link: 'https://www.google.com/shopping/product/16914877625280977865',
    })]);
    let lookups = 0;
    const searchOffersFn = async () => {
        lookups += 1;
        takeOverLock(db, lease);
        await lease.beat(MINUTE_MS);
        return { product_results: { stores: [{ name: 'Amazon', link: 'https://www.amazon.in/dp/B0UNIQUE0001', price: '₹6,999', extracted_price: 6999 }] } };
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options, searchFn, searchOffersFn, maxSearchesPerRun: 2, maxLookupsPerRun: 1, dailySearchLimit: 4,
    }));
    assert.equal(lookups, 1);
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.equal(summary.lookupsResolved, 0, 'the lookup result was never used');
    assert.deepEqual(giftKeys(db), []);
    assert.equal(stateDoc(db, LOCK_DOC).runId, 'other-run');
});

test('a lease lost during a Serper fallback request stops the run before the result is used', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const quota = new SerpApiError('quota_exhausted', 'SerpApi quota exhausted.', { status: 429, retryable: false });
    let serperCalls = 0;
    const serperSearchFn = async () => {
        serperCalls += 1;
        takeOverLock(db, lease);
        await lease.beat(MINUTE_MS);
        return { shopping: [] };
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options,
        searchFn: searchReturning(quota),
        serperEnabled: true,
        serperSearchFn,
        serperDailySearchLimit: 2,
        serperMaxSearchesPerRun: 2,
        maxSearchesPerRun: 2,
    }));
    assert.equal(serperCalls, 1, 'no second Serper call was made');
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.equal(summary.serperSearchesSucceeded, 0, 'the Serper response was not processed');
    assert.deepEqual(giftKeys(db), []);
    assert.equal(stateDoc(db, 'last-run'), undefined);
});

test('a lease lost before the persistence batches stops the run without writing any product', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options,
        searchFn: searchReturning(serpResponse([shoppingItem()])),
        maxSearchesPerRun: 1,
        readExistingRecords: async () => {
            takeOverLock(db, lease);
            await lease.beat(MINUTE_MS);
            return [];
        },
    }));
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.equal(summary.persistenceFailures, 0, 'a lost lease is not reported as a persistence failure');
    assert.deepEqual(giftKeys(db), []);
    assert.equal(stateDoc(db, 'last-run'), undefined);
});

test('a lease lost during the last batch still blocks the final sync-status write', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const originalBatch = db.batch.bind(db);
    db.batch = () => {
        const batch = originalBatch();
        const commit = batch.commit.bind(batch);
        batch.commit = async () => {
            await commit(); // a write already in progress may finish
            takeOverLock(db, lease);
            await lease.beat(MINUTE_MS);
        };
        return batch;
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options,
        searchFn: searchReturning(serpResponse([shoppingItem()])),
        maxSearchesPerRun: 1,
    }));
    assert.equal(giftKeys(db).length, 1, 'the in-progress batch finished');
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.equal(stateDoc(db, 'last-run'), undefined, 'no final status was persisted after the lease was lost');
    assert.equal(stateDoc(db, LOCK_DOC).runId, 'other-run');
});

test('a renewal failure marks the lease lost and stops the sync safely', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const original = db.runTransaction.bind(db);
    let failNext = false;
    db.runTransaction = async (fn) => {
        if (failNext) { failNext = false; throw new Error('simulated Firestore outage'); }
        return original(fn);
    };
    const searchFn = searchReturning(serpResponse([shoppingItem()]), serpResponse([shoppingItem()]));
    const wrapped = async (query) => {
        const response = await searchFn(query);
        failNext = true;
        await lease.beat(6 * MINUTE_MS);
        return response;
    };
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options, searchFn: wrapped, maxSearchesPerRun: 2, dailySearchLimit: 4,
    }));
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.match(summary.reason, /renewal-error/);
    assert.ok(summary.errors.some((entry) => entry.kind === 'lease-lost'), 'the failure is reported, not ignored');
    assert.equal(searchFn.calls.length, 1);
    assert.deepEqual(giftKeys(db), []);
    assert.equal(stateDoc(db, 'last-run'), undefined);
    assert.equal(lease.timers.active(), 0);
    assert.equal(db.store.has(LOCK_PATH), false, 'the lock this run still owned is released');
});

test('a run stops when its last confirmed lease expiry passes without a successful renewal', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const searchFn = async () => {
        lease.clock.advance(LOCK_TTL_MS + 1); // heartbeat ticks never ran, so ownership cannot be confirmed
        return serpResponse([shoppingItem()]);
    };
    const summary = await runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn, maxSearchesPerRun: 1 }));
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, true);
    assert.match(summary.reason, /expired/);
    assert.deepEqual(giftKeys(db), []);
});

test('heartbeat timers are cleaned up after a successful completion', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options, searchFn: searchReturning(serpResponse([shoppingItem()])), maxSearchesPerRun: 1,
    }));
    assert.equal(summary.status, 'completed');
    assert.equal(lease.timers.created, 1);
    assert.equal(lease.timers.active(), 0, 'the interval was cleared');
    lease.timers.fire(); // a stray tick after the run must be harmless
    await settle();
    assert.equal(db.store.has(LOCK_PATH), false, 'a stray tick cannot recreate or extend the released lock');
});

test('heartbeat timers are cleaned up after a failure', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const summary = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options,
        searchFn: searchReturning(serpResponse([shoppingItem()])),
        maxSearchesPerRun: 1,
        readExistingRecords: async () => { throw new Error('read failed'); },
    }));
    assert.equal(summary.status, 'failed');
    assert.equal(summary.leaseLost, undefined, 'an ordinary failure is not reported as a lost lease');
    assert.equal(lease.timers.created, 1);
    assert.equal(lease.timers.active(), 0, 'the interval was cleared');
    assert.equal(db.store.has(LOCK_PATH), false, 'the lock was released');
});

test('an in-flight renewal finishes before the lease is released', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    const events = [];
    const original = db.runTransaction.bind(db);
    let armGate = false;
    let openGate;
    const gate = new Promise((resolve) => { openGate = resolve; });
    db.runTransaction = async (fn) => {
        const deletesBefore = db.counters.deletes;
        const gated = armGate;
        armGate = false;
        if (gated) { events.push('renewal:start'); await gate; }
        const result = await original(fn);
        if (gated) events.push('renewal:committed');
        if (db.counters.deletes > deletesBefore) events.push('lease:released');
        return result;
    };
    let searchReturned;
    const searchDone = new Promise((resolve) => { searchReturned = resolve; });
    const searchFn = async () => {
        armGate = true;
        lease.timers.fire(); // starts a renewal that stays in flight
        await settle();
        searchReturned();
        return serpResponse([]);
    };

    let finished = false;
    const running = runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn, maxSearchesPerRun: 1 }))
        .then((value) => { finished = true; return value; });
    await searchDone;
    await settle();

    assert.equal(finished, false, 'the run waits for the renewal before finishing');
    assert.equal(db.store.has(LOCK_PATH), true, 'the lease is not released while a renewal is in flight');
    assert.deepEqual(events, ['renewal:start']);

    openGate();
    const summary = await running;
    assert.equal(summary.status, 'completed');
    assert.deepEqual(events, ['renewal:start', 'renewal:committed', 'lease:released']);
    assert.equal(db.store.has(LOCK_PATH), false);
});

test('busy-lock behaviour is intact: a live lease held by another run starts no heartbeat and stays untouched', async () => {
    const lease = createLeaseHarness();
    const held = leaseSeed({ runId: 'other-run', expiresAt: isoAt(NOW.getTime() + 5 * MINUTE_MS) });
    const db = createFakeDb({ [LOCK_PATH]: held });
    const fn = searchReturning(serpResponse([shoppingItem()]));
    const summary = await runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn: fn, maxSearchesPerRun: 1 }));
    assert.equal(summary.status, 'busy');
    assert.equal(fn.calls.length, 0);
    assert.equal(lease.timers.created, 0, 'no heartbeat is started without the lease');
    assert.deepEqual(stateDoc(db, LOCK_DOC), held);
});

test('overlapping-run behaviour is intact: the in-process guard refuses a second run and starts no second heartbeat', async () => {
    const db = createFakeDb();
    const lease = createLeaseHarness();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const slow = async () => { await gate; return serpResponse([]); };

    const running = runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn: slow, maxSearchesPerRun: 1 }));
    await settle();
    const overlapping = await runProductDiscoverySync(baseOptions(db, {
        ...lease.options, searchFn: searchReturning(serpResponse([])), maxSearchesPerRun: 1,
    }));
    assert.equal(overlapping.status, 'busy');
    assert.equal(lease.timers.created, 1, 'only the first run has a heartbeat');
    assert.equal(stateDoc(db, QUOTA_DOC).searchesUsed, 1, 'the refused run consumed no quota');

    release();
    const first = await running;
    assert.equal(first.status, 'completed');
    assert.equal(lease.timers.active(), 0);
    assert.equal(db.store.has(LOCK_PATH), false);

    // The in-process guard is released afterwards, so a later run starts normally.
    const later = await runProductDiscoverySync(baseOptions(db, { ...lease.options, searchFn: searchReturning(serpResponse([])), maxSearchesPerRun: 1 }));
    assert.equal(later.status, 'completed');
});