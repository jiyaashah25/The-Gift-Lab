import test from 'node:test';
import assert from 'node:assert/strict';
import { rankRecommendationsWithFallback, suggestNearbyInterests } from '../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { normalizeProduct } from '../src/services/products/productNormalizer.js';
import { PROFILES } from './eval/evalRunner.js';

const profile = (id) => PROFILES.find((p) => p.id.startsWith(id)).prefs;

test('an empty interest lists nearby categories that do have products', () => {
    const prefs = profile('P08'); // Books and Literature, kids, 200-900: no strict matches
    const { groupedRecommendations } = rankRecommendationsWithFallback(CURATED_CATALOGUE, prefs, { keywords: [] }, 6);
    const books = groupedRecommendations.find((g) => g.interest === 'Books and Literature');
    assert.equal(books.items.length, 0);
    assert.ok(books.suggestedInterests.length > 0, 'expected at least one suggestion');
    for (const s of books.suggestedInterests) {
        assert.notEqual(s.toLowerCase(), 'books and literature');
    }
});

test('suggestions never include an interest the user already selected', () => {
    const prefs = { ...profile('P23'), interests: ['Coffee and Tea', 'Food and Cooking'] };
    const suggestions = suggestNearbyInterests(CURATED_CATALOGUE, 'Coffee and Tea', prefs);
    assert.ok(!suggestions.includes('Food and Cooking'));
});

test('suggestions only count products inside the budget', () => {
    const prefs = { ...profile('P05'), minBudget: 0, maxBudget: 1 };
    assert.deepEqual(suggestNearbyInterests(CURATED_CATALOGUE, 'Coffee and Tea', prefs), []);
});

test('an interest with no reviewed adjacency gets an empty suggestion list, not an error', () => {
    const prefs = { ...profile('P05'), interests: ['Watches'] };
    assert.deepEqual(suggestNearbyInterests(CURATED_CATALOGUE, 'Watches', prefs), []);
});

test('a synced product titled with an age rating keeps that age through normalization', () => {
    const base = CURATED_CATALOGUE[0];
    const normalized = normalizeProduct({
        ...base,
        title: 'Wooden Puzzle for Kids Ages 4+',
        description: 'Colourful jigsaw puzzle',
        minAge: null,
    });
    assert.equal(normalized.minAge, 4);
});

test('a synced product with no age statement stays unknown, never guessed', () => {
    const base = CURATED_CATALOGUE[0];
    const normalized = normalizeProduct({ ...base, title: 'Plush Toy', description: 'soft plush', minAge: null });
    assert.equal(normalized.minAge, null);
});