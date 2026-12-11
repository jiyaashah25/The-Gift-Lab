import test from 'node:test';
import assert from 'node:assert/strict';
import { DISCOVERY_QUERY_PLAN } from '../src/services/products/productDiscoveryQueries.js';
import { buildDiscoveredCandidate } from '../src/services/products/productDiscoveryRecords.js';
import { SerpApiError, classifyProviderError, isProviderQuotaError } from '../src/services/products/serpApiClient.js';
import { SERPER_ENDPOINT, SerperError, normalizeSerperShoppingItem, searchSerperShopping } from '../src/services/products/serperClient.js';
import { SERPER_QUOTA_DOC, SYNC_STATE_COLLECTION, runProductDiscoverySync } from '../src/services/products/productSyncService.js';

const NOW = new Date('2026-12-10T06:00:00Z');
const CAMERA = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'instant camera gift India');
const SERPER_KEY = 'serper-test-key-abcdef123456';
const SERPAPI_KEY = 'serpapi-test-key-zyxwvu987654';
const NO_SLEEP = async () => { };

const serperItem = (overrides = {}) => ({
    title: 'Fujifilm Instax Mini 12 Instant Camera',
    link: 'https://www.amazon.in/dp/B0SERPER001',
    source: 'Amazon.in',
    price: '₹6,999',
    productId: '16914877625280977865',
    imageUrl: 'https://encrypted-tbn0.gstatic.com/shopping?q=abc',
    rating: 4.6,
    ratingCount: 540,
    position: 1,
    ...overrides,
});

function createFakeDb() {
    const store = new Map();
    const write = (path, data, options) => {
        store.set(path, options?.merge && store.has(path) ? { ...store.get(path), ...structuredClone(data) } : structuredClone(data));
    };
    return {
        store,
        collection: (name) => ({
            doc: (id) => {
                const path = `${name}/${id}`;
                return {
                    path,
                    async get() { return { exists: store.has(path), data: () => structuredClone(store.get(path)) }; },
                    async set(data, options) { write(path, data, options); },
                };
            },
        }),
        batch() {
            const ops = [];
            return {
                set(ref, data, options) { ops.push(() => write(ref.path, data, options)); },
                async commit() { ops.forEach((op) => op()); },
            };
        },
        async runTransaction(fn) {
            return fn({
                async get(ref) { return { exists: store.has(ref.path), data: () => structuredClone(store.get(ref.path)) }; },
                set(ref, data, options) { write(ref.path, data, options); },
                delete(ref) { store.delete(ref.path); },
            });
        },
    };
}

const quotaDoc = (db, id) => db.store.get(`${SYNC_STATE_COLLECTION}/${id}`);

const syncOptions = (db, overrides = {}) => ({
    db,
    now: NOW,
    dailySearchLimit: 10,
    maxSearchesPerRun: 2,
    maxLookupsPerRun: 0,
    apiKeyConfigured: true,
    queryPlan: [CAMERA],
    staticProducts: [],
    readExistingRecords: async () => [],
    sleep: NO_SLEEP,
    retryDelayMs: 0,
    serperEnabled: true,
    serperDailySearchLimit: 2,
    serperMaxSearchesPerRun: 1,
    ...overrides,
});

// ---------- Serper request and authentication ----------
test('Serper posts to the shopping endpoint with the key in the header and an India/English body', async () => {
    let call;
    const fetchImpl = async (url, init) => {
        call = { url, init };
        return { ok: true, status: 200, json: async () => ({ shopping: [] }) };
    };
    await searchSerperShopping('instant camera gift India', { apiKey: SERPER_KEY, fetchImpl });
    assert.equal(call.url, SERPER_ENDPOINT);
    assert.equal(call.url, 'https://google.serper.dev/shopping');
    assert.equal(call.init.method, 'POST');
    assert.equal(call.init.headers['X-API-KEY'], SERPER_KEY);
    assert.deepEqual(JSON.parse(call.init.body), { q: 'instant camera gift India', gl: 'in', hl: 'en' });
});

test('the Serper key never appears in the URL or body', async () => {
    let call;
    const fetchImpl = async (url, init) => { call = { url, init }; return { ok: true, status: 200, json: async () => ({ shopping: [] }) }; };
    await searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl });
    assert.equal(call.url.includes(SERPER_KEY), false);
    assert.equal(call.init.body.includes(SERPER_KEY), false);
});

test('a missing Serper key is an auth error and nothing is sent', async () => {
    let fetched = false;
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: '', fetchImpl: async () => { fetched = true; } }),
        (err) => err instanceof SerperError && err.kind === 'auth'
    );
    assert.equal(fetched, false);
});

test('HTTP 401 and 403 from Serper are auth errors', async () => {
    for (const status of [401, 403]) {
        await assert.rejects(
            () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: false, status, json: async () => ({}) }) }),
            (err) => err.kind === 'auth' && !err.message.includes(SERPER_KEY)
        );
    }
});

test('HTTP 429 from Serper is a rate limit, while HTTP 402 is a generic http error', async () => {
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }) }),
        (err) => err.kind === 'rate_limited'
    );
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: false, status: 402, json: async () => ({}) }) }),
        (err) => err.kind === 'http' && err.status === 402
    );
});

test('an HTTP 402 from Serper is not a fallback trigger', () => {
    assert.equal(isProviderQuotaError({ kind: 'http', status: 402 }), false);
});

test('HTTP 402 from Serper does not start a second Serper attempt in the same run', async () => {
    const db = createFakeDb();
    let serperCalls = 0;
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => { throw new SerpApiError('rate_limited', 'SerpApi rate limit reached.', { status: 429, retryable: true }); },
        retryDelayMs: 0,
        serperMaxSearchesPerRun: 3,
        serperDailySearchLimit: 10,
        serperSearchFn: async () => { serperCalls += 1; throw new SerperError('http', 'Serper responded with HTTP 402.', { status: 402 }); },
    }));
    assert.equal(serperCalls, 1);
    assert.equal(summary.serperSearchesSucceeded, 0);
    assert.equal(summary.status, 'quota-exhausted');
});

test('a Serper error body with an invalid key is auth, while a credits message is quota', async () => {
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ message: 'Invalid API key' }) }) }),
        (err) => err.kind === 'auth'
    );
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ message: 'You have run out of credits' }) }) }),
        (err) => err.kind === 'quota_exhausted'
    );
});

test('a malformed Serper response is bad_response, and a non-array shopping field is rejected', async () => {
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } }) }),
        (err) => err.kind === 'bad_response'
    );
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ shopping: 'nope' }) }) }),
        (err) => err.kind === 'bad_response'
    );
});

test('large integer productIds keep every digit when read from the raw Serper body', async () => {
    const raw = '{"shopping":[{"title":"Fujifilm Instax Mini 12 Instant Camera","link":"https://www.amazon.in/dp/B0X","productId":16914877625280977865,"price":"₹6,999"}]}';
    const json = await searchSerperShopping('q', {
        apiKey: SERPER_KEY,
        fetchImpl: async () => ({ ok: true, status: 200, text: async () => raw }),
    });
    assert.equal(normalizeSerperShoppingItem(json.shopping[0]).product_id, '16914877625280977865');
});

test('an inexact numeric productId is dropped rather than rounded', () => {
    const item = normalizeSerperShoppingItem({ title: 'x', link: 'https://www.amazon.in/dp/B0X', productId: 16914877625280977865, price: '₹1' });
    assert.equal(item.product_id, undefined);
});

test('a missing shopping field means no results, not an error', async () => {
    const json = await searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ searchParameters: {} }) }) });
    assert.ok(json);
});

test('a Serper error message never leaks the key', async () => {
    await assert.rejects(
        () => searchSerperShopping('q', { apiKey: SERPER_KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ message: `failed for ${SERPER_KEY}` }) }) }),
        (err) => !err.message.includes(SERPER_KEY)
    );
});

// ---------- Error classification shared with SerpApi ----------
test('SerpApi quota messages classify as quota, auth messages as auth, and others as api_error', () => {
    assert.equal(classifyProviderError('Your account has run out of searches.'), 'quota_exhausted');
    assert.equal(classifyProviderError('Invalid API key provided.'), 'auth');
    assert.equal(classifyProviderError("Google Product hasn't returned any results for this query."), 'api_error');
});

test('only rate-limit and quota kinds are fallback triggers', () => {
    assert.equal(isProviderQuotaError({ kind: 'rate_limited' }), true);
    assert.equal(isProviderQuotaError({ kind: 'quota_exhausted' }), true);
    for (const kind of ['auth', 'bad_response', 'api_error', 'timeout', 'network', 'http']) {
        assert.equal(isProviderQuotaError({ kind }), false, kind);
    }
    assert.equal(isProviderQuotaError(null), false);
});

// ---------- Normalisation and INR validation ----------
test('Serper fields map to the shared format: productId, imageUrl, ratingCount', () => {
    const normalized = normalizeSerperShoppingItem(serperItem());
    assert.equal(normalized.product_id, '16914877625280977865');
    assert.equal(normalized.thumbnail, 'https://encrypted-tbn0.gstatic.com/shopping?q=abc');
    assert.equal(normalized.reviews, 540);
    assert.equal(normalized.rating, 4.6);
    assert.equal(normalized.extracted_price, 6999);
});

test('only an explicit INR label yields a price', () => {
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: '₹6,999' })).extracted_price, 6999);
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: 'Rs. 1,299.50' })).extracted_price, 1299.5);
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: 'INR 500' })).extracted_price, 500);
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: '$49.99' })).extracted_price, undefined);
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: '₹1,000 – ₹2,000' })).extracted_price, undefined);
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: '₹6,999 $79' })).extracted_price, undefined);
    assert.equal(normalizeSerperShoppingItem(serperItem({ price: undefined })).extracted_price, undefined);
});

test('a Serper item without an explicit INR label is rejected by the shared builder', () => {
    const normalized = normalizeSerperShoppingItem(serperItem({ price: '$49.99' }));
    assert.equal(buildDiscoveredCandidate(normalized, CAMERA, { allowLookup: false }).rejected, 'invalid-or-unverified-inr-price');
});

test('a Serper item with a valid INR label and approved merchant is accepted with the existing source marker', () => {
    const out = buildDiscoveredCandidate(normalizeSerperShoppingItem(serperItem()), CAMERA, { allowLookup: false });
    assert.equal(out.record.source, 'serpapi-google-shopping');
    assert.match(out.record.id, /^serpapi-[a-f0-9]{24}$/);
    assert.equal(out.record.productUrl, 'https://www.amazon.in/dp/B0SERPER001');
    assert.equal(out.record.price, 6999);
    assert.equal(out.record.imageUrl, null, 'Google-hosted image is not reused');
    assert.equal(out.record.imageType, 'placeholder');
});

test('the Serper product ID matches the SerpApi product ID format, so the same product gets the same ID', () => {
    const fromSerper = buildDiscoveredCandidate(normalizeSerperShoppingItem(serperItem()), CAMERA, { allowLookup: false });
    const fromSerpApi = buildDiscoveredCandidate({
        title: 'Fujifilm Instax Mini 12 Instant Camera',
        link: 'https://www.amazon.in/dp/B0SERPER001',
        product_id: '16914877625280977865',
        price: '₹6,999',
        extracted_price: 6999,
    }, CAMERA);
    assert.equal(fromSerper.record.id, fromSerpApi.record.id);
});

// ---------- Link rejection and no lookups for Serper ----------
test('a Google-hosted Serper link is rejected, and no SerpApi lookup is queued for it', () => {
    const item = normalizeSerperShoppingItem(serperItem({ link: 'https://www.google.com/shopping/product/123' }));
    const out = buildDiscoveredCandidate(item, CAMERA, { allowLookup: false });
    assert.equal(out.record, undefined);
    assert.equal(out.rejected, 'no-direct-merchant-link');
    assert.equal(out.lookupCandidate, false);
});

test('an unsupported merchant link from Serper is rejected', () => {
    const item = normalizeSerperShoppingItem(serperItem({ link: 'https://www.unknown-shop.example/p/1' }));
    assert.equal(buildDiscoveredCandidate(item, CAMERA, { allowLookup: false }).rejected, 'no-direct-merchant-link');
});

test('relevance and second-hand rules still apply to Serper items', () => {
    assert.equal(buildDiscoveredCandidate(normalizeSerperShoppingItem(serperItem({ title: 'Kitchen Sink' })), CAMERA, { allowLookup: false }).rejected, 'irrelevant-to-query');
    assert.equal(buildDiscoveredCandidate(normalizeSerperShoppingItem(serperItem({ title: 'Refurbished Instax Camera' })), CAMERA, { allowLookup: false }).rejected, 'second-hand-or-blocked');
});

// ---------- Sync: fallback triggers, quota separation and limits ----------
test('SerpApi daily quota exhaustion falls back to Serper and charges only the Serper quota', async () => {
    const db = createFakeDb();
    let serperCalls = 0;
    const summary = await runProductDiscoverySync(syncOptions(db, {
        dailySearchLimit: 0,
        searchFn: async () => { throw new Error('SerpApi must not be called when its quota is spent'); },
        serperSearchFn: async () => { serperCalls += 1; return { shopping: [serperItem()] }; },
    }));
    assert.equal(serperCalls, 1);
    assert.equal(summary.serperSearchesSucceeded, 1);
    assert.equal(summary.created, 1);
    assert.equal(summary.status, 'completed', 'Serper covered the run, so the SerpApi quota is not a failure here');
    assert.equal(quotaDoc(db, SERPER_QUOTA_DOC).searchesUsed, 1);
    assert.equal(quotaDoc(db, 'serpapi-quota')?.searchesUsed ?? 0, 0, 'SerpApi quota is not charged for Serper');
    const stored = [...db.store.entries()].find(([p]) => p.startsWith('gifts/'))[1];
    assert.equal(stored.discoveryProvider, 'serper');
});

test('a genuine SerpApi rate limit falls back to Serper after the retry budget is spent', async () => {
    const db = createFakeDb();
    let serpApiCalls = 0;
    let serperCalls = 0;
    const rateLimited = new SerpApiError('rate_limited', 'SerpApi rate limit reached.', { status: 429, retryable: true });
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => { serpApiCalls += 1; throw rateLimited; },
        serperSearchFn: async () => { serperCalls += 1; return { shopping: [serperItem()] }; },
    }));
    assert.equal(serpApiCalls, 2, 'SerpApi retried once within its own budget');
    assert.equal(serperCalls, 1);
    assert.equal(summary.created, 1);
    assert.equal(summary.searchesAttempted, 2);
});

test('an authentication error from SerpApi never falls back to Serper', async () => {
    const db = createFakeDb();
    let serperCalls = 0;
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => { throw new SerpApiError('auth', 'SerpApi rejected the API key (HTTP 401).', { status: 401, retryable: false }); },
        serperSearchFn: async () => { serperCalls += 1; return { shopping: [serperItem()] }; },
    }));
    assert.equal(serperCalls, 0);
    assert.equal(summary.serperSearchesAttempted, 0);
});

test('a malformed SerpApi response never falls back to Serper', async () => {
    const db = createFakeDb();
    let serperCalls = 0;
    await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => { throw new SerpApiError('bad_response', 'SerpApi returned a non-JSON response.'); },
        serperSearchFn: async () => { serperCalls += 1; return { shopping: [] }; },
    }));
    assert.equal(serperCalls, 0);
});

test('with Serper disabled, SerpApi quota exhaustion stays a quota-exhausted run', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(syncOptions(db, {
        dailySearchLimit: 0,
        serperEnabled: false,
        searchFn: async () => ({ shopping_results: [] }),
        serperSearchFn: async () => { throw new Error('must not be called'); },
    }));
    assert.equal(summary.status, 'quota-exhausted');
    assert.equal(summary.serperSearchesAttempted, 0);
});

test('the Serper per-run limit caps calls even when SerpApi keeps failing', async () => {
    const db = createFakeDb();
    let serperCalls = 0;
    await runProductDiscoverySync(syncOptions(db, {
        dailySearchLimit: 0,
        serperMaxSearchesPerRun: 1,
        serperDailySearchLimit: 10,
        serperSearchFn: async () => { serperCalls += 1; return { shopping: [] }; },
    }));
    assert.equal(serperCalls, 1);
});

test('the Serper daily limit blocks further calls across runs', async () => {
    const db = createFakeDb();
    let serperCalls = 0;
    const options = syncOptions(db, {
        dailySearchLimit: 0,
        serperDailySearchLimit: 1,
        serperMaxSearchesPerRun: 1,
        serperSearchFn: async () => { serperCalls += 1; return { shopping: [] }; },
    });
    await runProductDiscoverySync(options);
    const second = await runProductDiscoverySync(options);
    assert.equal(serperCalls, 1);
    assert.equal(second.diagnostics.serperSkips['daily-limit'], 1);
    assert.equal(second.status, 'quota-exhausted');
});

test('a failed Serper call is recorded and the run is not reported as covered', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(syncOptions(db, {
        dailySearchLimit: 0,
        serperSearchFn: async () => { throw new SerperError('http', 'Serper responded with HTTP 500.', { status: 500 }); },
    }));
    assert.equal(summary.errors.find((e) => e.kind === 'serper-http').kind, 'serper-http');
    assert.equal(summary.serperSearchesSucceeded, 0);
    assert.equal(summary.status, 'quota-exhausted');
});

test('Serper results never trigger SerpApi product-detail lookups', async () => {
    const db = createFakeDb();
    let lookups = 0;
    await runProductDiscoverySync(syncOptions(db, {
        dailySearchLimit: 0,
        maxLookupsPerRun: 1,
        maxSearchesPerRun: 2,
        serperSearchFn: async () => ({ shopping: [serperItem({ link: 'https://www.google.com/shopping/product/1' })] }),
        searchOffersFn: async () => { lookups += 1; return {}; },
    }));
    assert.equal(lookups, 0);
});

test('a Serper result with a Google link is not stored', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(syncOptions(db, {
        dailySearchLimit: 0,
        serperSearchFn: async () => ({ shopping: [serperItem({ link: 'https://www.google.com/aclk?sa=l' })] }),
    }));
    assert.equal(summary.created, 0);
    assert.equal(summary.rejected['no-direct-merchant-link'], 1);
});