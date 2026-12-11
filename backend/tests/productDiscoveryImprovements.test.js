import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { DISCOVERY_QUERY_PLAN } from '../src/services/products/productDiscoveryQueries.js';
import { BROAD_SINGLE_WORDS, evaluateRelevance } from '../src/services/products/productRelevance.js';
import { enrichDiscoveredMetadata } from '../src/services/products/productMetadataEnrichment.js';
import {
    buildDiscoveredCandidate,
    buildDiscoveredProductId,
    canonicalizeMerchantUrl,
    canonicalProductUrl,
} from '../src/services/products/productDiscoveryRecords.js';
import { extractSellers, selectApprovedOffer } from '../src/services/products/productDetailLookup.js';
import { runProductDiscoverySync } from '../src/services/products/productSyncService.js';
import { SerpApiError, scrubSecrets, searchGoogleProductOffers } from '../src/services/products/serpApiClient.js';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';

const NOW = new Date('2026-12-10T06:00:00Z');
const CAMERA = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'instant camera gift India');
const NO_SLEEP = async () => { };

function createFakeDb() {
    const store = new Map();
    const deleted = [];
    const write = (path, data, options) => {
        store.set(path, options?.merge && store.has(path) ? { ...store.get(path), ...structuredClone(data) } : structuredClone(data));
    };
    return {
        store,
        deleted,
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
                delete(ref) { deleted.push(ref.path); store.delete(ref.path); },
            });
        },
    };
}

const item = (overrides = {}) => ({
    title: 'Fujifilm Instax Mini 12 Instant Camera',
    link: 'https://www.amazon.in/dp/B0INSTAX12',
    product_id: '16914877625280977865',
    extracted_price: 6999,
    price: '₹6,999',
    ...overrides,
});

const sync = (db, overrides = {}) => runProductDiscoverySync({
    db,
    now: NOW,
    dailySearchLimit: 10,
    maxSearchesPerRun: 4,
    maxLookupsPerRun: 1,
    apiKeyConfigured: true,
    queryPlan: [CAMERA],
    staticProducts: CURATED_CATALOGUE,
    readExistingRecords: async () => [...db.store.entries()]
        .filter(([p]) => p.startsWith('gifts/'))
        .map(([p, d]) => ({ ...d, id: p.split('/')[1] })),
    sleep: NO_SLEEP,
    retryDelayMs: 0,
    ...overrides,
});

// ---------- 2. Merchant links and lookup ----------
test('a Google-hosted product_link is never stored; the result becomes a lookup candidate instead', () => {
    const out = buildDiscoveredCandidate(item({ link: undefined, product_link: 'https://www.google.com/shopping/product/123' }), CAMERA);
    assert.equal(out.record, undefined);
    assert.equal(out.rejected, 'no-direct-merchant-link');
    assert.equal(out.lookupCandidate, true);
    assert.equal(out.productId, '16914877625280977865');
});

test('a direct approved merchant link is accepted without any lookup', () => {
    const out = buildDiscoveredCandidate(item(), CAMERA);
    assert.equal(out.record.productUrl, 'https://www.amazon.in/dp/B0INSTAX12');
    assert.equal(out.lookupCandidate, undefined);
});

test('lookup selects the first seller with an approved direct link and explicit INR price', () => {
    const sellers = [
        { name: 'Google redirect', link: 'https://www.google.com/aclk?sa=l&ai=abc', total_price: '₹6,999' },
        { name: 'Unknown shop', link: 'https://www.unknown-shop.example/p/1', total_price: '₹6,999' },
        { name: 'Flipkart', link: 'https://www.flipkart.com/instax/p/itm1?pid=ABC&affid=zzz', total_price: '₹6,499' },
    ];
    const out = selectApprovedOffer(sellers, { title: 'Fujifilm Instax Mini 12 Instant Camera', productId: '16914877625280977865', entry: CAMERA });
    assert.equal(out.record.merchant, 'Flipkart');
    assert.equal(out.record.productUrl, 'https://www.flipkart.com/instax/p/itm1?pid=ABC');
    assert.equal(out.record.price, 6499);
});

test('lookup rejects sellers without an explicit INR price and reports why', () => {
    const out = selectApprovedOffer(
        [{ name: 'Amazon', link: 'https://www.amazon.in/dp/B0X', total_price: '$49.99' }],
        { title: 'Instax', productId: '1', entry: CAMERA }
    );
    assert.equal(out.record, undefined);
    assert.equal(out.rejected, 'no-approved-offer');
    assert.equal(out.sellerReasons['lookup-price-foreign-currency'], 1);
});

test('empty store lists are reported as having no stores', () => {
    assert.equal(selectApprovedOffer([], { title: 'x', productId: '16914877625280977865', entry: CAMERA }).rejected, 'lookup-no-stores');
    assert.deepEqual(extractSellers({ product_results: { stores: [{ link: 'x' }] } }).length, 1);
});

test('product-detail lookup rejects malformed product IDs before any request is made', async () => {
    await assert.rejects(
        () => searchGoogleProductOffers('../../etc', { apiKey: 'k', fetchImpl: async () => { throw new Error('must not fetch'); } }),
        (err) => err instanceof SerpApiError && err.kind === 'bad_request'
    );
});

test('lookups consume the same per-run and daily quota as searches', async () => {
    const db = createFakeDb();
    const searchFn = async () => ({ shopping_results: [item({ link: undefined, product_link: 'https://www.google.com/shopping/product/16914877625280977865' })] });
    let lookups = 0;
    const searchOffersFn = async () => {
        lookups += 1;
        return { product_results: { stores: [{ name: 'Amazon', link: 'https://www.amazon.in/dp/B0UNIQUE0001', price: '₹6,999', extracted_price: 6999 }] } };
    };
    const summary = await sync(db, { searchFn, searchOffersFn, maxSearchesPerRun: 2, maxLookupsPerRun: 1, dailySearchLimit: 10 });
    assert.equal(lookups, 1);
    assert.equal(summary.lookupsAttempted, 1);
    assert.equal(summary.lookupsResolved, 1);
    assert.equal(summary.created, 1);
    assert.ok(summary.searchesAttempted <= 2, 'lookup and search together stay inside the run cap');
    assert.equal(db.store.get(`${'productSyncState'}/serpapi-quota`).searchesUsed, summary.searchesAttempted);
});

test('a lookup failure is recorded and makes the run partial rather than fully successful', async () => {
    const db = createFakeDb();
    const searchFn = async () => ({ shopping_results: [item({ link: undefined, product_link: 'https://www.google.com/x' })] });
    const searchOffersFn = async () => { throw new SerpApiError('timeout', 'SerpApi request timed out.', { retryable: true }); };
    const summary = await sync(db, { searchFn, searchOffersFn, maxSearchesPerRun: 2, maxLookupsPerRun: 1 });
    assert.equal(summary.status, 'partial');
    assert.equal(summary.errors[0].kind, 'lookup-timeout');
    assert.equal(summary.created, 0);
});

test('with no lookup budget, Google-only results are rejected and no lookup is attempted', async () => {
    const db = createFakeDb();
    let lookups = 0;
    const summary = await sync(db, {
        searchFn: async () => ({ shopping_results: [item({ link: undefined, product_link: 'https://www.google.com/x' })] }),
        searchOffersFn: async () => { lookups += 1; return {}; },
        maxSearchesPerRun: 1,
        maxLookupsPerRun: 1,
    });
    assert.equal(lookups, 0, 'a single-search run keeps its only unit for searching');
    assert.equal(summary.rejected['no-direct-merchant-link'], 1);
});

// ---------- 5. Identity and canonical URLs ----------
test('tracking, affiliate and fragment parameters are removed and do not change identity', () => {
    const clean = 'https://www.amazon.in/dp/B0ABC';
    const dirty = 'https://www.amazon.in/dp/B0ABC/?utm_source=google&utm_medium=cpc&tag=affiliate-21&ref=sr_1_2#reviews';
    assert.equal(canonicalizeMerchantUrl(dirty), clean);
    assert.equal(canonicalProductUrl(dirty), canonicalProductUrl(clean));
    assert.equal(
        buildDiscoveredProductId({ sourceProductId: '1', merchant: 'Amazon', productUrl: clean }),
        buildDiscoveredProductId({ sourceProductId: '1', merchant: 'Amazon', productUrl: dirty })
    );
});

test('Flipkart identity parameters are kept and only those', () => {
    assert.equal(
        canonicalizeMerchantUrl('https://www.flipkart.com/p/itm1/?pid=ABC&affid=x&lid=L1'),
        'https://www.flipkart.com/p/itm1?lid=L1&pid=ABC'
    );
});

test('non-HTTPS, malformed and unapproved URLs cannot be canonicalised into storage', () => {
    assert.equal(canonicalizeMerchantUrl('http://www.amazon.in/dp/B0'), null);
    assert.equal(canonicalizeMerchantUrl('not a url'), null);
    assert.equal(canonicalizeMerchantUrl(''), null);
});

test('a second discovered product with the same canonical URL but a different ID is skipped', async () => {
    const db = createFakeDb();
    const first = item({ product_id: 'A1', link: 'https://www.amazon.in/dp/B0SAME' });
    const second = item({ product_id: 'B2', link: 'https://www.amazon.in/dp/B0SAME/?tag=x' });
    const summary = await sync(db, { searchFn: async () => ({ shopping_results: [first, second] }), maxSearchesPerRun: 1 });
    assert.equal(summary.created, 1);
    assert.equal(summary.rejected['duplicate-discovered-url'], 1, 'in-run duplicate is counted as skipped');
    assert.equal(summary.skipped, 1);
});

// ---------- 3. Relevance ----------
test('Indian naming and synonyms are accepted for relevant products', () => {
    const earbudsQuery = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'wireless earbuds gift India');
    assert.equal(evaluateRelevance('boAt Airdopes Neckband Bluetooth Earphones', earbudsQuery).relevant, true);
    const watercolor = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'watercolor paint set gift India');
    assert.equal(evaluateRelevance('Camlin Water Colour Paint Set 24 Shades', watercolor).relevant, true);
});

test('used, refurbished, replica, counterfeit and second-hand products are rejected', () => {
    for (const title of ['Used Instax Camera', 'Refurbished Instax Camera', 'Replica Instax Camera', 'Counterfeit Instax Camera', 'Pre-owned Instax camera']) {
        assert.equal(evaluateRelevance(title, CAMERA).relevant, false, title);
    }
});

test('category-unrelated products that match a broad phrase are rejected', () => {
    assert.equal(evaluateRelevance('CCTV Camera 2MP Dome', CAMERA).reason, 'category-unrelated');
});

test('no query plan term is a broad single word', () => {
    for (const entry of DISCOVERY_QUERY_PLAN) {
        for (const term of entry.requiredTerms) {
            assert.equal(BROAD_SINGLE_WORDS.has(term.toLowerCase()), false, `${entry.query} uses broad term "${term}"`);
        }
    }
});

test('a broad word alone is not enough: "game" does not prove a board game', () => {
    const gaming = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'board game gift India');
    assert.equal(evaluateRelevance('Gaming Mouse Pad Large', gaming).relevant, false);
});

// ---------- 4. Evidence-based metadata ----------
test('metadata uses explicit title wording only', () => {
    const meta = enrichDiscoveredMetadata({ title: 'Instant Camera', description: '' });
    assert.deepEqual(meta.occasionTags, []);
    assert.deepEqual(meta.relationshipTags, []);
    assert.deepEqual(meta.genderTags, []);
    assert.deepEqual(meta.giftingIntentTags, []);
});

test('explicit birthday, anniversary and recipient wording produce matching tags', () => {
    const meta = enrichDiscoveredMetadata({ title: 'Birthday Photo Album for Girlfriend', description: 'Personalised anniversary keepsake' });
    assert.deepEqual(meta.occasionTags.sort(), ['Anniversary', 'Birthday']);
    assert.deepEqual(meta.relationshipTags, ['Girlfriend']);
    assert.ok(meta.giftingIntentTags.includes('personalized'));
});

test('generic gift wording never assigns a romantic or gendered tag', () => {
    const meta = enrichDiscoveredMetadata({ title: 'Premium Gift Box for Everyone', description: 'Perfect present' });
    assert.deepEqual(meta.relationshipTags, []);
    assert.deepEqual(meta.genderTags, []);
    assert.deepEqual(meta.occasionTags, []);
});

test('an explicit women\'s product gets a female gender tag, which the existing gate uses', () => {
    const meta = enrichDiscoveredMetadata({ title: "Women's Silver Bracelet" });
    assert.deepEqual(meta.genderTags, ['female']);
});

test('a discovered product with explicit female tag is excluded for a male recipient by existing safety', () => {
    const { record } = buildDiscoveredCandidate(
        item({ title: "Women's Instant Camera Strap Gift", link: 'https://www.amazon.in/dp/B0WOMEN' }),
        CAMERA
    );
    const preferences = {
        ageGroup: 'young_adults', age: 25, gender: 'Male', relationship: 'Friend', occasion: 'Other',
        interests: ['Photography'], personality: [], minBudget: 1000, maxBudget: 10000,
    };
    assert.equal(record.genderTags[0], 'female');
    assert.equal(scoreAndRankProducts([record], preferences).length, 0);
});

test('products without gifting context are retained in the catalogue but not forced into recommendations', async () => {
    const db = createFakeDb();
    const summary = await sync(db, { searchFn: async () => ({ shopping_results: [item()] }), maxSearchesPerRun: 1 });
    assert.equal(summary.created, 1);
    const stored = [...db.store.entries()].find(([p]) => p.startsWith('gifts/serpapi-'))[1];
    assert.deepEqual(stored.occasionTags, []);
    const preferences = {
        ageGroup: 'young_adults', age: 25, gender: 'Male', relationship: 'Friend', occasion: 'Birthday',
        interests: ['Photography'], personality: [], minBudget: 1000, maxBudget: 10000,
    };
    assert.equal(scoreAndRankProducts([stored], preferences).length, 0, 'the existing context gate still applies');
});

test('reviewed, explicitly tagged discovered products can be recommended by the existing engine', () => {
    const { record } = buildDiscoveredCandidate(item({ title: 'Birthday Instant Camera Gift' }), CAMERA);
    const preferences = {
        ageGroup: 'young_adults', age: 25, gender: 'Male', relationship: 'Friend', occasion: 'Birthday',
        interests: ['Photography'], personality: [], minBudget: 1000, maxBudget: 10000,
    };
    assert.equal(record.occasionTags[0], 'Birthday');
    assert.equal(scoreAndRankProducts([record], preferences).length, 1);
});

// ---------- 6. Images ----------
test('Google-hosted thumbnails are never stored and the placeholder fallback is used', () => {
    const { record } = buildDiscoveredCandidate(item({ thumbnail: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:abc' }), CAMERA);
    assert.equal(record.imageUrl, null);
    assert.equal(record.imageType, 'placeholder');
});

test('an image on an approved merchant host is kept with a canonical URL', () => {
    const { record } = buildDiscoveredCandidate(item({ thumbnail: 'https://www.amazon.in/images/I/abc.jpg?tag=x' }), CAMERA);
    assert.equal(record.imageUrl, 'https://www.amazon.in/images/I/abc.jpg');
    assert.equal(record.imageType, 'marketplace');
});

// ---------- 7. Redaction ----------
test('secret scrubbing removes every occurrence of the key from text', () => {
    assert.equal(scrubSecrets('key=abc123 and abc123 again', 'abc123'), 'key=[REDACTED] and [REDACTED] again');
    assert.equal(scrubSecrets('no secret here', ''), 'no secret here');
});

// ---------- Existing curated protection still holds ----------
test('discovered products cannot reuse a curated product ID', async () => {
    const curated = CURATED_CATALOGUE.find((p) => p.productUrl);
    const db = createFakeDb();
    db.store.set(`gifts/${curated.id}`, { ...curated, source: 'curated-catalogue' });
    await sync(db, { searchFn: async () => ({ shopping_results: [item({ link: curated.productUrl })] }), maxSearchesPerRun: 1 });
    assert.equal(db.store.get(`gifts/${curated.id}`).title, curated.title);
    assert.equal(db.deleted.filter((p) => p.startsWith('gifts/')).length, 0);
});