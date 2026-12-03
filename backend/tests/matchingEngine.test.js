import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

test('matchingEngine excludes products above maxBudget and ranks matches descending', () => {
  const preferences = {
    ageGroup: 'young_adults',
    interests: ['Photography', 'Art'],
    personality: ['Creative', 'Sentimental'],
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 2000,
    maxBudget: 8000,
  };

  const results = scoreAndRankProducts(CURATED_CATALOGUE, preferences, {
    keywords: ['instant camera', 'creative gift'],
  });

  assert.ok(results.length > 0, 'Expected matching products within budget');

  for (const item of results) {
    if (item.price !== null) {
      assert.ok(item.price <= 8000, `Product ${item.title} exceeded maxBudget: ${item.price}`);
    }
    assert.ok(item.matchScore >= 0 && item.matchScore <= 100, 'Score must be normalized 0..100');
  }

  for (let i = 1; i < results.length; i += 1) {
    assert.ok(
      results[i - 1].matchScore >= results[i].matchScore,
      'Results must be sorted descending by matchScore'
    );
  }

  // Instax Mini 12 (₹7,499, Photography + Art, Creative + Sentimental, Birthday) should score highest
  assert.equal(results[0].id, 'curated-instax-mini-12');
});

test('matchingEngine verifies exact 40/25/20/15 weighted score formula', () => {
  const sample = [
    {
      id: 'test-item-1',
      title: 'Test Camera',
      description: 'Camera',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      minAge: 10,
      maxAge: 80,
      price: 5000,
      priceStatus: 'verified',
      currency: 'INR',
      imageUrl: '/assets/gifts/photography.svg',
      productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
      merchant: 'Amazon',
    },
  ];

  const preferences = {
    ageGroup: 'adults',
    interests: ['Photography'],
    personality: ['Creative'],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 1000,
    maxBudget: 6000,
  };

  const [ranked] = scoreAndRankProducts(sample, preferences, { keywords: [] });
  const expected = Math.round(
    0.4 * ranked.scoreBreakdown.interest +
      0.25 * ranked.scoreBreakdown.personality +
      0.2 * ranked.scoreBreakdown.occasion +
      0.15 * ranked.scoreBreakdown.budget
  );
  assert.equal(ranked.matchScore, expected);
  assert.equal(ranked.scoreBreakdown.interest, 100);
  assert.equal(ranked.scoreBreakdown.personality, 100);
  assert.equal(ranked.scoreBreakdown.occasion, 100);
});

