import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groupRecommendationsByInterest,
  scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

test('1. One selected interest returns relevant products only', () => {
  const results = scoreAndRankProducts(
    CURATED_CATALOGUE,
    {
      ageGroup: 'young_adults',
      interests: ['Photography'],
      personality: ['Creative', 'Artistic'],
      relationship: 'Best Friend',
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 12000,
    },
    { keywords: ['instant camera', 'tripod'] }
  );

  assert.ok(results.length >= 4, `Expected at least 4 Photography options, got ${results.length}`);
  for (const item of results) {
    assert.ok(
      item.matchedInterests.includes('Photography'),
      `Expected Photography match, got ${item.title} (${item.category})`
    );
  }
});

test('2 & 5. Multiple selected interests enforce strict filtering (no unrelated categories)', () => {
  const selected = ['Gaming', 'Technology and Gadgets', 'Photography'];
  const results = scoreAndRankProducts(
    CURATED_CATALOGUE,
    {
      ageGroup: 'young_adults',
      interests: selected,
      personality: ['Gamer', 'Tech-savvy', 'Creative'],
      relationship: 'Brother',
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 15000,
    },
    { keywords: ['gaming mouse', 'mechanical keyboard', 'headphones', 'instant camera'] }
  );

  assert.ok(results.length >= 10);

  const forbiddenIds = new Set([
    'curated-philips-airfryer',
    'curated-ugaoo-peace-lily',
    'curated-boldfit-yoga-mat',
    'curated-minimalist-skincare-kit',
    'curated-huft-dog-toy',
    'curated-lakme-lipstick-kit',
  ]);

  for (const item of results) {
    assert.equal(
      forbiddenIds.has(item.id),
      false,
      `Unrelated product ${item.title} leaked into Gaming/Tech/Photography results`
    );
    assert.ok(
      item.matchedInterests.some((m) => selected.includes(m)),
      `Item ${item.title} has no selected interest match`
    );
  }
});

test('3. Different relationship selections influence ranking and tie-breaks', () => {
  const basePrefs = {
    ageGroup: 'adults',
    interests: ['Coffee and Tea', 'Stationery', 'Jewellery'],
    personality: ['Minimalist', 'Sentimental'],
    occasion: 'Birthday',
    minBudget: 400,
    maxBudget: 2500,
  };

  const forBoss = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...basePrefs,
    relationship: 'Boss',
  });
  const forGirlfriend = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...basePrefs,
    relationship: 'Girlfriend',
  });

  assert.ok(forBoss.length > 0 && forGirlfriend.length > 0);
  // Girlfriend should rank GIVA Sterling Silver Pendant higher than Boss does
  const gfPendantRank = forGirlfriend.findIndex((i) => i.id === 'curated-giva-silver-pendant');
  const bossPendantRank = forBoss.findIndex((i) => i.id === 'curated-giva-silver-pendant');
  assert.ok(gfPendantRank >= 0 && bossPendantRank >= 0);
  assert.ok(
    gfPendantRank <= bossPendantRank,
    `Expected Girlfriend (${gfPendantRank}) to rank pendant at least as high as Boss (${bossPendantRank})`
  );
  assert.ok(
    forBoss[0].id === 'curated-parker-jotter' ||
      forBoss[0].id === 'curated-instacuppa-french-press' ||
      forBoss[0].id === 'curated-vahdam-tea-box'
  );
});

test('4. Multiple expanded personality selections affect personalityScore', () => {
  const results = scoreAndRankProducts(CURATED_CATALOGUE, {
    ageGroup: 'adults',
    interests: ['Books and Literature'],
    personality: ['Bookworm', 'Calm', 'Spiritual', 'Intellectual'],
    relationship: 'Mentor',
    occasion: 'Birthday',
    minBudget: 200,
    maxBudget: 1000,
  });

  assert.ok(results.length >= 3);
  const ikigai = results.find((i) => i.id === 'curated-ikigai-book');
  assert.ok(ikigai, 'Expected Ikigai to match Books + Calm/Spiritual/Bookworm');
  assert.ok(ikigai.scoreBreakdown.personality >= 75);
});

test('6. Multiple products returned per selected interest without cross-group duplicates', () => {
  const prefs = {
    ageGroup: 'young_adults',
    interests: ['Gaming', 'Technology and Gadgets', 'Photography'],
    personality: ['Gamer', 'Tech-savvy', 'Creative'],
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 15000,
  };

  const ranked = scoreAndRankProducts(CURATED_CATALOGUE, prefs);
  const grouped = groupRecommendationsByInterest(ranked, prefs, 6);

  assert.equal(grouped.length, 3);
  const seenAcrossGroups = new Set();

  for (const section of grouped) {
    assert.ok(
      section.items.length >= 4,
      `Expected >= 4 products for ${section.interest}, got ${section.items.length}`
    );
    for (const item of section.items) {
      assert.equal(
        seenAcrossGroups.has(item.id),
        false,
        `Duplicate product ${item.id} appeared in multiple interest sections`
      );
      seenAcrossGroups.add(item.id);
    }
  }
});

test('7. Unavailable interest returns empty results with honest explanation (no unrelated padding)', () => {
  const prefs = {
    ageGroup: 'adults',
    interests: ['Underwater Basket Weaving'],
    personality: ['Creative'],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 5000,
  };

  const ranked = scoreAndRankProducts(CURATED_CATALOGUE, prefs);
  assert.equal(ranked.length, 0);

  const grouped = groupRecommendationsByInterest(ranked, prefs, 6);
  assert.equal(grouped[0].count, 0);
  assert.ok(grouped[0].emptyReason?.includes('Underwater Basket Weaving'));
});

test('9. Budget filtering strictly excludes products above maxBudget', () => {
  const results = scoreAndRankProducts(CURATED_CATALOGUE, {
    ageGroup: 'young_adults',
    interests: ['Photography', 'Gaming'],
    personality: ['Creative', 'Gamer'],
    relationship: 'Brother',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 3000,
  });

  assert.ok(results.length > 0);
  for (const item of results) {
    if (item.price !== null) {
      assert.ok(item.price <= 3000, `${item.title} exceeded maxBudget 3000: ${item.price}`);
    }
  }
});

test('Weighted score formula 40/25/20/15 remains exact', () => {
  const sample = [
    {
      id: 'test-item-1',
      title: 'Test Camera',
      description: 'Instant camera',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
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

  const [ranked] = scoreAndRankProducts(sample, {
    ageGroup: 'adults',
    interests: ['Photography'],
    personality: ['Creative'],
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 1000,
    maxBudget: 6000,
  });

  const expected = Math.round(
    0.4 * ranked.scoreBreakdown.interest +
      0.25 * ranked.scoreBreakdown.personality +
      0.2 * ranked.scoreBreakdown.occasion +
      0.15 * ranked.scoreBreakdown.budget
  );
  assert.equal(ranked.matchScore, expected);
});
