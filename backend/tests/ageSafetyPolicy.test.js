import test from 'node:test';
import assert from 'node:assert/strict';
import {
    evaluateAgeSuitability,
    groupRecommendationsByInterest,
    scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import { normalizeProduct } from '../src/services/products/productNormalizer.js';
import { mapShopifyProductToGift, SHOPIFY_STORES } from '../src/services/products/shopifyStorefrontAdapter.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const base = {
    description: 'A test gift',
    category: 'Toys',
    interests: ['Experiences and Activities'],
    personalityTags: ['Playful'],
    occasionTags: ['Birthday'],
    relationshipTags: [],
    giftingIntentTags: ['fun'],
    price: 1000,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    imageUrl: '/assets/gifts/placeholder.svg',
    productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
    merchant: 'Amazon',
};

function product(id, overrides = {}) {
    return { ...base, id, title: `Test product ${id}`, ...overrides };
}

const prefs = (ageGroup, extra = {}) => ({
    ageGroup,
    gender: 'Other',
    interests: ['Experiences and Activities'],
    personality: ['Playful'],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 100,
    maxBudget: 5000,
    ...extra,
});

// ---------- exact-age enforcement ----------

test('exact age: a verified minAge above the recipient age is excluded', () => {
    const p = product('min-15', { minAge: 15 });
    assert.equal(evaluateAgeSuitability(p, prefs('teens', { age: 14 })).eligible, false);
    assert.equal(evaluateAgeSuitability(p, prefs('teens', { age: 15 })).eligible, true);
});

test('exact age: verified minAge equal to or below recipient age is eligible', () => {
    const p = product('min-8', { minAge: 8 });
    assert.equal(evaluateAgeSuitability(p, prefs('kids', { age: 8 })).eligible, true);
    assert.equal(evaluateAgeSuitability(p, prefs('kids', { age: 7 })).eligible, false);
});

// ---------- age-group-only uses youngest age in the group ----------

test('group-only Kids uses youngest age 3: minAge 3 passes, minAge 4 fails', () => {
    assert.equal(evaluateAgeSuitability(product('k3', { minAge: 3 }), prefs('kids')).eligible, true);
    assert.equal(evaluateAgeSuitability(product('k4', { minAge: 4 }), prefs('kids')).eligible, false);
    assert.equal(evaluateAgeSuitability(product('k12', { minAge: 12 }), prefs('kids')).eligible, false);
});

test('group-only Teens uses youngest age 13: minAge 13 passes, minAge 16 fails', () => {
    assert.equal(evaluateAgeSuitability(product('t13', { minAge: 13 }), prefs('teens')).eligible, true);
    assert.equal(evaluateAgeSuitability(product('t16', { minAge: 16 }), prefs('teens')).eligible, false);
});

test('group-only Young Adults, Adults and Seniors use their youngest bounds', () => {
    assert.equal(evaluateAgeSuitability(product('ya20', { minAge: 20 }), prefs('young_adults')).eligible, true);
    assert.equal(evaluateAgeSuitability(product('ya22', { minAge: 22 }), prefs('young_adults')).eligible, false);
    assert.equal(evaluateAgeSuitability(product('ad31', { minAge: 31 }), prefs('adults')).eligible, true);
    assert.equal(evaluateAgeSuitability(product('se60', { minAge: 60 }), prefs('seniors')).eligible, true);
    assert.equal(evaluateAgeSuitability(product('se65', { minAge: 65 }), prefs('seniors')).eligible, false);
});

test('group-only selection does not use simple range overlap', () => {
    // minAge 16 overlaps the Kids range 3-12 only if maxAge were considered; under the youngest rule it must fail.
    assert.equal(evaluateAgeSuitability(product('k-overlap', { minAge: 10 }), prefs('kids')).eligible, false);
});

// ---------- unknown age suitability ----------

test('unknown age is excluded for Kids', () => {
    assert.equal(evaluateAgeSuitability(product('u-kids', { minAge: null }), prefs('kids')).eligible, false);
});

test('unknown age is excluded for Teens, including exact-age selection', () => {
    assert.equal(evaluateAgeSuitability(product('u-teens', { minAge: null }), prefs('teens')).eligible, false);
    assert.equal(
        evaluateAgeSuitability(product('u-teens-exact', { minAge: null }), prefs('teens', { age: 15 })).eligible,
        false
    );
});

test('unknown age remains eligible for Young Adults, Adults and Seniors', () => {
    for (const group of ['young_adults', 'adults', 'seniors']) {
        assert.equal(
            evaluateAgeSuitability(product(`u-${group}`, { minAge: null }), prefs(group)).eligible,
            true,
            `unknown age should be allowed for ${group}`
        );
    }
});

test('missing minAge field is treated the same as unknown', () => {
    const p = product('missing-field');
    delete p.minAge;
    assert.equal(evaluateAgeSuitability(p, prefs('kids')).eligible, false);
    assert.equal(evaluateAgeSuitability(p, prefs('adults')).eligible, true);
});

// ---------- no arbitrary maximum-age restriction ----------

test('a legacy maxAge value never excludes an otherwise suitable product', () => {
    const p = product('legacy-max', { minAge: 10, maxAge: 40 });
    assert.equal(evaluateAgeSuitability(p, prefs('seniors')).eligible, true);
    assert.equal(evaluateAgeSuitability(p, prefs('seniors', { age: 75 })).eligible, true);
});

test('normaliser never emits a maxAge and keeps unknown minAge as null', () => {
    const normalized = normalizeProduct({
        title: 'Plain product',
        productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
        price: 999,
        maxAge: 40,
    });
    assert.equal(normalized.minAge, null);
    assert.equal('maxAge' in normalized, false);
});

test('normaliser preserves a verified minAge', () => {
    const normalized = normalizeProduct({
        title: 'Verified product',
        productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
        price: 999,
        minAge: 8,
    });
    assert.equal(normalized.minAge, 8);
});

// ---------- Shopify: no invented ages ----------

test('Shopify mapping does not invent ages for toys or other products', () => {
    const store = SHOPIFY_STORES.find((s) => s.merchant === 'Crossword');
    const toy = mapShopifyProductToGift(
        {
            id: 9001,
            handle: 'barbie-doll-playset',
            title: 'Barbie Doll Playset Collectible',
            product_type: 'Doll',
            tags: [],
            variants: [{ price: '999.00', available: true }],
            images: [{ src: 'https://cdn.shopify.com/s/files/toy.jpg' }],
        },
        store,
        '2026-12-09'
    );
    const other = mapShopifyProductToGift(
        {
            id: 9002,
            handle: 'mystery-book',
            title: 'Mystery Paperback Novel',
            product_type: 'Book',
            tags: [],
            variants: [{ price: '499.00', available: true }],
            images: [{ src: 'https://cdn.shopify.com/s/files/book.jpg' }],
        },
        store,
        '2026-12-09'
    );
    assert.ok(toy && other);
    assert.equal(toy.minAge, null);
    assert.equal('maxAge' in toy, false);
    assert.equal(other.minAge, null);
    assert.equal('maxAge' in other, false);
});

// ---------- Demon Slayer / mature manga for younger recipients ----------

test('Demon Slayer no longer carries an assumed age and is excluded for Teens', () => {
    const ds = CURATED_CATALOGUE.find((p) => p.id === 'curated-demon-slayer-vol1');
    assert.ok(ds);
    assert.equal(ds.minAge, undefined);
    assert.equal(ds.maxAge, undefined);
    const results = scoreAndRankProducts([ds], {
        ageGroup: 'teens',
        gender: 'Other',
        interests: ['Anime and Pop Culture'],
        personality: ['Creative'],
        relationship: 'Friend',
        occasion: 'Birthday',
        minBudget: 100,
        maxBudget: 5000,
    });
    assert.equal(results.length, 0);
});

test('Demon Slayer remains eligible for Adults (unknown age allowed)', () => {
    const ds = CURATED_CATALOGUE.find((p) => p.id === 'curated-demon-slayer-vol1');
    const results = scoreAndRankProducts([ds], {
        ageGroup: 'adults',
        gender: 'Other',
        interests: ['Anime and Pop Culture'],
        personality: ['Creative'],
        relationship: 'Friend',
        occasion: 'Birthday',
        minBudget: 100,
        maxBudget: 5000,
    });
    assert.equal(results.length, 1);
});

// ---------- curated corrections ----------

test('curated catalogue: no record carries a maxAge', () => {
    assert.equal(CURATED_CATALOGUE.filter((p) => 'maxAge' in p).length, 0);
});

test('curated catalogue: only evidenced minimum ages remain', () => {
    const withMin = CURATED_CATALOGUE.filter((p) => typeof p.minAge === 'number');
    assert.deepEqual(
        withMin.map((p) => [p.id, p.minAge]).sort(),
        [
            ['curated-durex-lights-off-eye-mask', 21],
            ['curated-durex-positions-of-play-card-game', 21],
            ['curated-durex-turn-on-couples-card-game', 21],
            ['curated-lego-orchid', 18],
            ['curated-monopoly-india', 8],
            ['shopify-crossword-9728794427609', 14],
        ]
    );
});

test('curated LEGO Orchid is corrected from 12 to 18', () => {
    const lego = CURATED_CATALOGUE.find((p) => p.id === 'curated-lego-orchid');
    assert.equal(lego.minAge, 18);
});

test('curated Sony DualSense has unknown age (no evidenced minimum)', () => {
    const ds = CURATED_CATALOGUE.find((p) => p.id === 'curated-sony-dualsense');
    assert.equal(ds.minAge, undefined);
});

test('Clue Conspiracy 14+ is excluded from Teens group-only selection and allowed at exact age 14', () => {
    const clue = CURATED_CATALOGUE.find((p) => p.id === 'shopify-crossword-9728794427609');
    assert.equal(evaluateAgeSuitability(clue, prefs('teens')).eligible, false);
    assert.equal(evaluateAgeSuitability(clue, prefs('teens', { age: 14 })).eligible, true);
});

// ---------- honest empty state ----------

test('Kids with only unknown-age products returns an honest age-specific empty reason', () => {
    const candidates = [product('unknown-toy', { minAge: null, title: 'Experience toy' })];
    const preferences = prefs('kids');
    const ranked = scoreAndRankProducts(candidates, preferences);
    assert.equal(ranked.length, 0);

    const grouped = groupRecommendationsByInterest(ranked, preferences, 6);
    assert.equal(grouped[0].count, 0);
    assert.match(grouped[0].emptyReason, /not verified for this age group/);
    assert.match(grouped[0].emptyReason, /exact age/);
});

test('empty reason stays generic when no product was hidden for age', () => {
    const preferences = prefs('kids');
    const ranked = scoreAndRankProducts([], preferences);
    const grouped = groupRecommendationsByInterest(ranked, preferences, 6);
    assert.match(grouped[0].emptyReason, /No verified products matched/);
});

test('Kids still receives a verified product with minAge 3', () => {
    const verified = product('verified-kids', { minAge: 3 });
    const ranked = scoreAndRankProducts([verified], prefs('kids'));
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].id, 'verified-kids');
});

test('ageExcludedByInterest is non-enumerable, so array equality is unchanged', () => {
    const ranked = scoreAndRankProducts([], prefs('adults'));
    assert.deepEqual(ranked, []);
    assert.equal(Object.keys(ranked).includes('ageExcludedByInterest'), false);
});