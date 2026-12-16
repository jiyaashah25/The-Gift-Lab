import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import { INTIMATE_CATALOGUE } from '../src/services/products/intimateCatalogueData.js';
import { userProfileUpdateSchema } from '../src/models/schemas.js';

const partner = {
    ageGroup: 'young_adults',
    age: 25,
    gender: 'Male',
    relationship: 'Boyfriend',
    occasion: 'Anniversary',
    interests: ['Books and Literature', 'Photography', 'Travel and Adventure', 'Fitness and Sports', 'Experiences and Activities'],
    personality: ['Romantic', 'Intellectual', 'Adventurous', 'Traditional'],
    minBudget: 0,
    maxBudget: 100000,
    allowBroaderSuggestions: true,
};

const intimateIds = new Set(INTIMATE_CATALOGUE.map((p) => p.id));

test('adult items are never recommended without the signed-in user confirming 18+', () => {
    const ranked = scoreAndRankProducts(INTIMATE_CATALOGUE, { ...partner, adultOptIn: false });
    assert.equal(ranked.filter((item) => intimateIds.has(item.id)).length, 0);
});

test('a missing adultOptIn is treated the same as no consent', () => {
    const ranked = scoreAndRankProducts(INTIMATE_CATALOGUE, { ...partner });
    assert.equal(ranked.filter((item) => intimateIds.has(item.id)).length, 0);
});

test('consent alone is not enough: the recipient must still be an exact age 21+', () => {
    const ranked = scoreAndRankProducts(INTIMATE_CATALOGUE, { ...partner, age: 19, adultOptIn: true });
    assert.equal(ranked.filter((item) => intimateIds.has(item.id)).length, 0);
});

test('with consent, an exact age 21+ partner can receive adult items', () => {
    const ranked = scoreAndRankProducts(INTIMATE_CATALOGUE, { ...partner, adultOptIn: true });
    assert.ok(ranked.some((item) => intimateIds.has(item.id)), 'expected at least one adult item');
});

test('the profile schema accepts a consent-only update and keeps name optional', () => {
    assert.equal(userProfileUpdateSchema.safeParse({ adultConsent: true }).success, true);
    assert.equal(userProfileUpdateSchema.safeParse({ adultConsent: false }).success, true);
    assert.equal(userProfileUpdateSchema.safeParse({ adultConsent: 'yes' }).success, false);
});