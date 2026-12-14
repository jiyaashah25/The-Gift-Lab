import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { INTIMATE_CATALOGUE } from '../src/services/products/intimateCatalogueData.js';
import {
    getIntimateClassificationStatus,
    getTrustedGiftClassification,
    isTrustedIntimate,
    isTrustedRomantic,
} from '../src/services/products/trustedGiftClassifications.js';
import { validateCatalogueProducts } from '../src/services/products/catalogueValidator.js';
import {
    inferMerchantFromUrl,
    isValidMerchantUrl,
    SUPPORTED_MERCHANTS,
} from '../src/services/products/productNormalizer.js';

const INTIMATE_IDS = INTIMATE_CATALOGUE.map((product) => product.id);
const PERMITTED = ['Boyfriend', 'Girlfriend', 'Husband', 'Wife'];

const baseGirlfriend = {
    // The signed-in user has confirmed 18+ (server-side consent); eligibility rules are tested below.
    adultOptIn: true,
    ageGroup: 'young_adults',
    gender: 'Female',
    relationship: 'Girlfriend',
    occasion: 'Anniversary',
    interests: ['Experiences and Activities'],
    personality: ['Romantic'],
    minBudget: 500,
    maxBudget: 5000,
    romanticIntent: true,
};

function intimateIdsFor(preferences) {
    return scoreAndRankProducts(CURATED_CATALOGUE, preferences)
        .filter((product) => INTIMATE_IDS.includes(product.id))
        .map((product) => product.id);
}

test('the adult couples catalogue is non-empty and fully included in the curated catalogue', () => {
    assert.ok(INTIMATE_CATALOGUE.length >= 1);
    for (const product of INTIMATE_CATALOGUE) {
        assert.ok(CURATED_CATALOGUE.some((item) => item.id === product.id), product.id);
    }
});

test('every adult couples product is registered as a trusted intimate and romantic product', () => {
    for (const product of INTIMATE_CATALOGUE) {
        assert.equal(getIntimateClassificationStatus(product), 'trusted-intimate', product.id);
        assert.equal(isTrustedIntimate(product), true, product.id);
        assert.equal(isTrustedRomantic(product), true, product.id);
    }
});

test('every adult couples product also carries minAge 21 and only the four permitted relationships', () => {
    for (const product of INTIMATE_CATALOGUE) {
        assert.equal(product.minAge, 21, product.id);
        assert.deepEqual([...product.relationshipTags].sort(), [...PERMITTED].sort(), product.id);
    }
});

test('adult couples products pass catalogue validation and merchant checks', () => {
    const { errors } = validateCatalogueProducts(INTIMATE_CATALOGUE);
    assert.deepEqual(errors, []);
    for (const product of INTIMATE_CATALOGUE) {
        assert.equal(isValidMerchantUrl(product.productUrl), true, product.id);
        assert.equal(inferMerchantFromUrl(product.productUrl), product.merchant, product.id);
        assert.ok(SUPPORTED_MERCHANTS.includes(product.merchant), product.merchant);
    }
});

test('adult couples products have verified prices only when a verification date is recorded', () => {
    for (const product of INTIMATE_CATALOGUE) {
        if (product.priceStatus === 'verified') {
            assert.ok(product.lastVerifiedAt, product.id);
        }
    }
});

test('eligible partners aged 21 or over receive the adult couples products', () => {
    const cases = [
        { ...baseGirlfriend, age: 25 },
        { ...baseGirlfriend, age: 21 },
        { ...baseGirlfriend, age: 22, relationship: 'Boyfriend', gender: 'Male' },
        { ...baseGirlfriend, age: 30, ageGroup: 'adults', relationship: 'Wife' },
        { ...baseGirlfriend, age: 40, ageGroup: 'adults', relationship: 'Husband', gender: 'Male' },
    ];
    for (const preferences of cases) {
        const ids = intimateIdsFor(preferences);
        assert.equal(ids.length, INTIMATE_IDS.length, JSON.stringify(preferences));
    }
});

test('eligible partners receive them on Valentine\'s Day even with unrelated interests', () => {
    const ids = intimateIdsFor({
        ...baseGirlfriend,
        age: 26,
        occasion: "Valentine's Day",
        interests: ['Books and Literature'],
    });
    assert.equal(ids.length, INTIMATE_IDS.length);
});

test('eligible partners receive them on a birthday only when romantic intent is chosen', () => {
    const birthday = {
        ...baseGirlfriend,
        age: 28,
        occasion: 'Birthday',
        interests: ['Books and Literature'],
    };
    assert.equal(intimateIdsFor({ ...birthday, romanticIntent: false }).length, 0);
    assert.equal(intimateIdsFor({ ...birthday, romanticIntent: true }).length, INTIMATE_IDS.length);
});

test('no exact age means no adult couples products, even for an adult age group', () => {
    for (const ageGroup of ['young_adults', 'adults', 'seniors']) {
        const preferences = { ...baseGirlfriend, ageGroup };
        delete preferences.age;
        assert.deepEqual(intimateIdsFor(preferences), [], ageGroup);
    }
});

test('an exact age under 21 never receives adult couples products', () => {
    for (const age of [1, 16, 18, 19, 20]) {
        assert.deepEqual(intimateIdsFor({ ...baseGirlfriend, age }), [], String(age));
    }
});

test('non-integer or non-numeric ages never receive adult couples products', () => {
    for (const age of [20.9, 21.5, '25', NaN, null]) {
        assert.deepEqual(intimateIdsFor({ ...baseGirlfriend, age }), [], String(age));
    }
});

test('other relationships never receive adult couples products regardless of age', () => {
    const relationships = [
        'Partner',
        'Fiancé / Fiancée',
        'Friend',
        'Best Friend',
        'Colleague',
        'Boss',
        'Brother',
        'Sister',
        'Father',
        'Mother',
        'Other',
    ];
    for (const relationship of relationships) {
        assert.deepEqual(
            intimateIdsFor({ ...baseGirlfriend, age: 30, ageGroup: 'adults', relationship }),
            [],
            relationship
        );
    }
});

test('the maximum budget still applies to adult couples products', () => {
    const ids = intimateIdsFor({ ...baseGirlfriend, age: 30, ageGroup: 'adults', maxBudget: 1000 });
    assert.deepEqual(ids, ['curated-durex-lights-off-eye-mask']);
});

test('an adult product reusing a trusted ID with a different URL is rejected for everyone', () => {
    const original = INTIMATE_CATALOGUE[0];
    const forged = {
        ...original,
        productUrl: 'https://www.durexindia.com/products/some-other-product',
    };
    assert.equal(getTrustedGiftClassification(forged), null);
    assert.equal(getIntimateClassificationStatus(forged), 'untrusted-intimate-id');

    const results = scoreAndRankProducts([forged], { ...baseGirlfriend, age: 30 });
    assert.equal(results.length, 0);
});

test('an adult product reusing a trusted ID from an unreviewed source is rejected', () => {
    const original = INTIMATE_CATALOGUE[0];
    for (const source of ['serper', 'amazon', 'shopify-storefront-api', '']) {
        const forged = { ...original, source };
        assert.equal(getIntimateClassificationStatus(forged), 'untrusted-intimate-id', source);
        assert.equal(scoreAndRankProducts([forged], { ...baseGirlfriend, age: 30 }).length, 0, source);
    }
});

test('ordinary catalogue products are unaffected by the adult couples additions', () => {
    const ordinary = CURATED_CATALOGUE.filter((product) => !INTIMATE_IDS.includes(product.id));
    assert.ok(ordinary.every((product) => !isTrustedIntimate(product)));
});