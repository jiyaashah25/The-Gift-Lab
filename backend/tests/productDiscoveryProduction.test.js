import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { DISCOVERY_QUERY_PLAN } from '../src/services/products/productDiscoveryQueries.js';
import { buildDiscoveredCandidate, buildRecordFromSellerOffer } from '../src/services/products/productDiscoveryRecords.js';
import { extractStores, selectApprovedOffer } from '../src/services/products/productDetailLookup.js';
import { runProductDiscoverySync } from '../src/services/products/productSyncService.js';
import { PAGE_TOKEN_PATTERN, SerpApiError, scrubSecrets, searchGoogleProductOffers } from '../src/services/products/serpApiClient.js';

const NOW = new Date('2026-12-10T06:00:00Z');
const CAMERA = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'instant camera gift India');
const PRODUCT_ID = '16914877625280977865';
const PAGE_TOKEN = 'eyJlaSI6Im9nU1phSVBZTjUyRndia1BwdktWMFFJIiwicHJvZHVjdGlkIjoiIiwiY2F0YWxvZ2lkIjoiMTY5MTQ4Nzc2MjUyODA5Nzc4NjUifQ';
const NO_SLEEP = async () => { };

// A Google Shopping result in the documented shape: product_link is a Google item page, no merchant link field.
const documentedShoppingResult = (overrides = {}) => ({
    position: 1,
    title: 'Fujifilm Instax Mini 12 Instant Camera',
    product_link: `https://www.google.com/shopping/product/${PRODUCT_ID}?gl=in`,
    product_id: PRODUCT_ID,
    immersive_product_page_token: PAGE_TOKEN,
    serpapi_product_api: 'https://serpapi.com/search.json?engine=google_product&page_token=...',
    source: 'Amazon.in',
    price: '₹6,999',
    extracted_price: 6999,
    rating: 4.6,
    reviews: 540,
    thumbnail: 'https://encrypted-tbn0.gstatic.com/shopping?q=tbn:abc',
    ...overrides,
});

const approvedStore = (overrides = {}) => ({
    position: 1,
    name: 'Amazon.in',
    link: 'https://www.amazon.in/dp/B0INSTAX12',
    title: 'Fujifilm Instax Mini 12 Instant Camera',
    price: '₹6,999',
    extracted_price: 6999,
    details_and_offers: ['In stock online'],
    ...overrides,
});

// ---------- Real response shapes ----------
test('a documented shopping result (Google product_link, no merchant link) becomes a page-token lookup candidate', () => {
    const out = buildDiscoveredCandidate(documentedShoppingResult(), CAMERA);
    assert.equal(out.record, undefined, 'Google item page is never stored as a merchant URL');
    assert.equal(out.rejected, 'no-direct-merchant-link');
    assert.equal(out.lookupCandidate, true);
    assert.equal(out.pageToken, PAGE_TOKEN);
    assert.equal(out.productId, PRODUCT_ID);
});

test('a shopping result with no page token but a valid product ID is still a lookup candidate', () => {
    const out = buildDiscoveredCandidate(documentedShoppingResult({ immersive_product_page_token: undefined }), CAMERA);
    assert.equal(out.lookupCandidate, true);
    assert.equal(out.pageToken, null);
});

test('a shopping result with neither a usable token nor a numeric product ID is not looked up', () => {
    const out = buildDiscoveredCandidate(
        documentedShoppingResult({ immersive_product_page_token: undefined, product_id: 'abc/../x' }),
        CAMERA
    );
    assert.equal(out.lookupCandidate, false);
});

test('a malformed page token is never used as a lookup identifier', () => {
    const out = buildDiscoveredCandidate(documentedShoppingResult({ immersive_product_page_token: '../../etc/passwd' }), CAMERA);
    assert.equal(out.pageToken, null);
    assert.equal(PAGE_TOKEN_PATTERN.test('../../etc/passwd'), false);
});

test('the page-token lookup rejects invalid identifiers before any request is made', async () => {
    let fetched = false;
    const fetchImpl = async () => { fetched = true; return { ok: true, status: 200, json: async () => ({}) }; };
    await assert.rejects(
        () => searchGoogleProductOffers({ pageToken: 'short' }, { apiKey: 'k', fetchImpl }),
        (err) => err instanceof SerpApiError && err.kind === 'bad_request'
    );
    await assert.rejects(
        () => searchGoogleProductOffers({}, { apiKey: 'k', fetchImpl }),
        (err) => err.kind === 'bad_request'
    );
    assert.equal(fetched, false);
});

test('the documented page-token request sends engine google_product with page_token and INR parameters', async () => {
    let requested;
    const fetchImpl = async (url) => { requested = new URL(url); return { ok: true, status: 200, json: async () => ({}) }; };
    await searchGoogleProductOffers({ pageToken: PAGE_TOKEN }, { apiKey: 'k-test', fetchImpl });
    assert.equal(requested.searchParams.get('engine'), 'google_product');
    assert.equal(requested.searchParams.get('page_token'), PAGE_TOKEN);
    assert.equal(requested.searchParams.get('product_id'), null);
    assert.equal(requested.searchParams.get('currency'), 'INR');
    assert.equal(requested.searchParams.get('gl'), 'in');
});

// ---------- Store extraction and offer URLs ----------
test('stores are read from the documented product_results.stores path', () => {
    assert.equal(extractStores({ product_results: { stores: [approvedStore()] } }).length, 1);
    assert.deepEqual(extractStores({ sellers_results: { online_sellers: [approvedStore()] } }), []);
    assert.deepEqual(extractStores({}), []);
});

test('an approved store link with an explicit INR price becomes a record with a canonical URL', () => {
    const out = buildRecordFromSellerOffer(
        approvedStore({ link: 'https://www.amazon.in/dp/B0INSTAX12/?utm_source=google&tag=aff-21#reviews' }),
        { title: 'Instax', productId: PRODUCT_ID, entry: CAMERA }
    );
    assert.equal(out.record.productUrl, 'https://www.amazon.in/dp/B0INSTAX12');
    assert.equal(out.record.merchant, 'Amazon');
    assert.equal(out.record.price, 6999);
    assert.equal(out.record.priceStatus, 'indicative');
    assert.equal(out.record.lastVerifiedAt, null);
});

test('Google redirect, unapproved, HTTP and search-page store links are never stored', () => {
    const cases = {
        'https://www.google.com/aclk?sa=l&ai=abc': 'lookup-no-approved-merchant-link',
        'https://www.google.co.in/shopping/product/1': 'lookup-no-approved-merchant-link',
        'https://bit.ly/abc123': 'lookup-no-approved-merchant-link',
        'http://www.amazon.in/dp/B0INSTAX12': 'lookup-no-approved-merchant-link',
        'https://www.amazon.in/s?k=camera': 'lookup-no-approved-merchant-link',
        'javascript:alert(1)': 'lookup-no-approved-merchant-link',
    };
    for (const [link, reason] of Object.entries(cases)) {
        const out = buildRecordFromSellerOffer(approvedStore({ link }), { title: 'Instax', productId: PRODUCT_ID, entry: CAMERA });
        assert.equal(out.record, undefined, link);
        assert.equal(out.rejected, reason, link);
    }
});

test('a second-hand store offer and a foreign-currency store offer are rejected', () => {
    const second = buildRecordFromSellerOffer(approvedStore({ condition: 'Refurbished' }), { title: 'Instax', productId: PRODUCT_ID, entry: CAMERA });
    assert.equal(second.rejected, 'lookup-second-hand-offer');
    const foreign = buildRecordFromSellerOffer(approvedStore({ price: '$49.99', extracted_price: 49.99 }), { title: 'Instax', productId: PRODUCT_ID, entry: CAMERA });
    assert.equal(foreign.rejected, 'lookup-price-foreign-currency');
});

test('lookup picks the first valid store and reports why earlier stores were rejected', () => {
    const stores = [
        approvedStore({ link: 'https://www.google.com/aclk?x=1' }),
        approvedStore({ condition: 'Used' }),
        approvedStore({ link: 'https://www.flipkart.com/instax/p/itm1?pid=ABC', name: 'Flipkart', price: '₹6,499', extracted_price: 6499 }),
    ];
    const out = selectApprovedOffer(stores, { title: 'Fujifilm Instax Mini 12 Instant Camera', productId: PRODUCT_ID, entry: CAMERA });
    assert.equal(out.record.merchant, 'Flipkart');
    assert.equal(out.sellerReasons['lookup-no-approved-merchant-link'], 1);
    assert.equal(out.sellerReasons['lookup-second-hand-offer'], 1);
});

// ---------- Sync behaviour: lookup failure, fallback, persistence, diagnostics ----------
function createFakeDb({ failCommit = false } = {}) {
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
                async commit() {
                    if (failCommit) throw new Error('UNAVAILABLE: firestore down');
                    ops.forEach((op) => op());
                },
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

const syncOptions = (db, overrides = {}) => ({
    db,
    now: NOW,
    dailySearchLimit: 10,
    maxSearchesPerRun: 3,
    maxLookupsPerRun: 1,
    apiKeyConfigured: true,
    queryPlan: [CAMERA],
    staticProducts: CURATED_CATALOGUE,
    readExistingRecords: async () => [],
    sleep: NO_SLEEP,
    retryDelayMs: 0,
    ...overrides,
});

test('a lookup failure does not invalidate valid direct-link results from the same run', async () => {
    const db = createFakeDb();
    const directItem = {
        title: 'Fujifilm Instax Mini 12 Instant Camera',
        link: 'https://www.amazon.in/dp/B0DIRECT0001',
        product_id: '16914877625280900001',
        price: '₹6,999',
        extracted_price: 6999,
    };
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({ shopping_results: [directItem, documentedShoppingResult()] }),
        searchOffersFn: async () => { throw new SerpApiError('api_error', 'Google Product hasn\'t returned any results for this query.'); },
        maxSearchesPerRun: 2,
    }));
    assert.equal(summary.created, 1, 'the valid direct-link product is still saved');
    assert.equal(summary.lookupsAttempted, 1);
    assert.equal(summary.errors.find((e) => e.kind === 'lookup-api_error').kind, 'lookup-api_error');
    assert.equal(summary.status, 'partial', 'the failed lookup is visible in the run status');
});

test('a lookup that returns no stores is recorded as lookup-no-stores and saves nothing', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({ shopping_results: [documentedShoppingResult()] }),
        searchOffersFn: async () => ({ product_results: { title: 'Fujifilm' } }),
        maxSearchesPerRun: 2,
    }));
    assert.equal(summary.created, 0);
    assert.equal(summary.rejected['lookup-lookup-no-stores'], 1);
    assert.equal(summary.diagnostics.storesSeen, 0);
});

test('a successful lookup uses the page token and records store diagnostics', async () => {
    const db = createFakeDb();
    const seen = [];
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({ shopping_results: [documentedShoppingResult()] }),
        searchOffersFn: async (identifier) => {
            seen.push(identifier);
            return { product_results: { stores: [approvedStore({ link: 'https://www.google.com/aclk?x=1' }), approvedStore()] } };
        },
        maxSearchesPerRun: 2,
    }));
    assert.deepEqual(seen, [{ pageToken: PAGE_TOKEN }]);
    assert.equal(summary.lookupsResolved, 1);
    assert.equal(summary.created, 1);
    assert.equal(summary.diagnostics.storesSeen, 2);
    assert.equal(summary.diagnostics.storeRejections['lookup-no-approved-merchant-link'], 1);
    assert.equal(summary.diagnostics.lookupCandidates, 1);
});

test('a Firestore batch failure is reported as a persistence failure, never as created products', async () => {
    const db = createFakeDb({ failCommit: true });
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({
            shopping_results: [{
                title: 'Fujifilm Instax Mini 12 Instant Camera',
                link: 'https://www.amazon.in/dp/B0PERSIST01',
                product_id: '1',
                price: '₹6,999',
                extracted_price: 6999,
            }]
        }),
        maxSearchesPerRun: 1,
    }));
    assert.equal(summary.created, 0, 'nothing is reported created when the commit failed');
    assert.equal(summary.persistenceFailures, 1);
    assert.equal(summary.diagnostics.persistenceFailures, 1);
    assert.equal(summary.status, 'partial');
    assert.equal(summary.errors.find((e) => e.kind === 'persistence').kind, 'persistence');
    assert.equal([...db.store.keys()].filter((k) => k.startsWith('gifts/')).length, 0);
});

test('diagnostics report every stage of the pipeline', async () => {
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({ shopping_results: [documentedShoppingResult(), documentedShoppingResult({ title: 'Kitchen Sink' })] }),
        searchOffersFn: async () => ({ product_results: { stores: [approvedStore()] } }),
        maxSearchesPerRun: 2,
    }));
    const d = summary.diagnostics;
    assert.equal(d.searchResultsReceived, 2);
    assert.equal(d.directMerchantLinks, 0);
    assert.equal(d.lookupCandidates, 1);
    assert.equal(d.storesSeen, 1);
    assert.equal(summary.rejected['irrelevant-to-query'], 1);
    assert.equal(summary.lookupsResolved, 1);
});

test('lookups never exceed the configured lookup budget even with many candidates', async () => {
    const db = createFakeDb();
    let lookups = 0;
    const items = Array.from({ length: 5 }, (_, i) => documentedShoppingResult({
        product_id: `1691487762528097780${i}`,
        immersive_product_page_token: `${PAGE_TOKEN}${i}`,
    }));
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({ shopping_results: items }),
        searchOffersFn: async () => { lookups += 1; return { product_results: { stores: [] } }; },
        maxSearchesPerRun: 2,
        maxLookupsPerRun: 1,
    }));
    assert.equal(lookups, 1);
    assert.equal(summary.lookupsAttempted, 1);
});

test('one shared offer link found through two results is stored only once', async () => {
    const db = createFakeDb();
    const direct = {
        title: 'Fujifilm Instax Mini 12 Instant Camera',
        link: 'https://www.amazon.in/dp/B0SHARED001',
        product_id: '1',
        price: '₹6,999',
        extracted_price: 6999,
    };
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => ({ shopping_results: [direct, { ...direct, product_id: '2', link: 'https://www.amazon.in/dp/B0SHARED001/?tag=x' }] }),
        maxSearchesPerRun: 1,
    }));
    assert.equal(summary.created, 1);
    assert.equal(summary.skipped, 1);
});

test('summaries and error messages never contain the API key', async () => {
    const key = 'secret-key-value-9876';
    const db = createFakeDb();
    const summary = await runProductDiscoverySync(syncOptions(db, {
        searchFn: async () => { throw new SerpApiError('network', scrubSecrets(`fail api_key=${key}`, key), { retryable: false }); },
        maxSearchesPerRun: 1,
    }));
    assert.equal(JSON.stringify(summary).includes(key), false);
});