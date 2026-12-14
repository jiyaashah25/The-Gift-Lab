import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const familyPreferences = {
    ageGroup: 'adults',
    age: 50,
    gender: 'Female',
    relationship: 'Mother',
    occasion: "Valentine's Day",
    interests: ['Photography', 'Fitness and Sports', 'Travel and Adventure'],
    personality: ['Traditional'],
    minBudget: 1000,
    maxBudget: 5000,
};

test("Valentine's Day with a non-partner relationship falls back to normal results, not zero", () => {
    const ranked = scoreAndRankProducts(CURATED_CATALOGUE, familyPreferences);
    assert.ok(ranked.length > 0, 'a Mother recipient should still receive recommendations');
});