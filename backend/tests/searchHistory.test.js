import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSavedRecommendationResult,
  findOwnedSearchById,
} from '../src/controllers/giftController.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { AppError } from '../src/utils/apiResponse.js';

function createMockSearchDb(docsMap) {
  return {
    collection(name) {
      assert.equal(name, 'giftSearches');
      return {
        doc(id) {
          return {
            async get() {
              const data = docsMap.get(id);
              return {
                id,
                exists: data !== undefined,
                data: () => (data ? structuredClone(data) : undefined),
              };
            },
          };
        },
      };
    },
  };
}

test('findOwnedSearchById returns exact persisted recommendations for owning UID and enforces ownership', async () => {
  const sampleProduct = {
    id: 'prod-1',
    title: 'Sony WH-CH720N Wireless Headphones',
    description: 'Lightweight wireless ANC headphones.',
    imageUrl: 'https://example.com/sony.jpg',
    imageType: 'marketplace',
    price: 8990,
    priceStatus: 'verified',
    currency: 'INR',
    merchant: 'Amazon',
    productUrl: 'https://www.amazon.in/dp/B0BT54W9J2',
    category: 'Audio',
    interests: ['Technology and Gadgets'],
    personalityTags: ['Tech-savvy'],
    occasionTags: ['Birthday'],
    availability: 'In Stock',
    lastVerifiedAt: '2026-12-01T00:00:00.000Z',
    source: 'curated',
    matchScore: 95,
    scoreBreakdown: { interest: 100, personality: 90, context: 100, budget: 90 },
    matchExplanation: 'Strong match for Technology and Gadgets.',
    matchedInterests: ['Technology and Gadgets'],
    primaryInterest: 'Technology and Gadgets',
  };

  const docs = new Map([
    [
      'search-owned-1',
      {
        userId: 'user-a',
        preferences: {
          recipientName: 'Riya',
          ageGroup: 'young_adults',
          gender: 'Female',
          relationship: 'Best Friend',
          interests: ['Technology and Gadgets'],
          personality: ['Tech-savvy'],
          occasion: 'Birthday',
          minBudget: 1000,
          maxBudget: 10000,
        },
        aiIntelligence: {
          categories: ['Audio'],
          productTypes: ['headphones'],
          keywords: ['wireless headphones'],
          considerations: [],
          reasoning: 'Matched original search preferences.',
        },
        aiStatus: {
          provider: 'gemini',
          model: 'gemini-2.5-flash-lite',
          usedFallback: false,
          reason: null,
        },
        recommendations: [sampleProduct],
        groupedRecommendations: [
          {
            interest: 'Technology and Gadgets',
            items: [sampleProduct],
            count: 1,
            emptyReason: null,
          },
        ],
        totalMatches: 1,
      },
    ],
  ]);

  const db = createMockSearchDb(docs);

  const ownedResult = await findOwnedSearchById(db, 'search-owned-1', 'user-a');
  assert.equal(ownedResult.searchId, 'search-owned-1');
  assert.equal(ownedResult.recommendations.length, 1);
  assert.equal(ownedResult.recommendations[0].title, 'Sony WH-CH720N Wireless Headphones');
  assert.equal(ownedResult.recommendations[0].productUrl, 'https://www.amazon.in/dp/B0BT54W9J2');
  assert.equal(ownedResult.groupedRecommendations[0].interest, 'Technology and Gadgets');

  await assert.rejects(
    () => findOwnedSearchById(db, 'search-owned-1', 'user-b'),
    (err) => err instanceof AppError && err.statusCode === 403 && err.code === 'FORBIDDEN'
  );

  await assert.rejects(
    () => findOwnedSearchById(db, 'missing-id', 'user-a'),
    (err) => err instanceof AppError && err.statusCode === 404 && err.code === 'NOT_FOUND'
  );
});

test('buildSavedRecommendationResult hydrates legacy preview-only records without re-running discovery', () => {
  const curatedSample = CURATED_CATALOGUE[0];
  const legacyDoc = {
    userId: 'user-a',
    preferences: {
      recipientName: 'Kabir',
      ageGroup: 'adults',
      relationship: 'Colleague',
      interests: curatedSample.interests.slice(0, 1),
      personality: ['Practical'],
      occasion: 'Birthday',
      minBudget: 200,
      maxBudget: 2000,
    },
    aiIntelligence: {
      categories: ['Stationery'],
      productTypes: ['pen'],
      keywords: ['pen'],
      considerations: [],
      reasoning: 'Legacy preview reconstruction.',
    },
    recommendationsPreview: [
      {
        id: curatedSample.id,
        title: curatedSample.title,
        price: curatedSample.price,
        priceStatus: curatedSample.priceStatus,
        merchant: curatedSample.merchant,
        matchScore: 88,
        productUrl: curatedSample.productUrl,
        imageUrl: curatedSample.imageUrl,
      },
    ],
  };

  const result = buildSavedRecommendationResult('legacy-1', legacyDoc);
  assert.equal(result.searchId, 'legacy-1');
  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].title, curatedSample.title);
  assert.equal(result.recommendations[0].description, curatedSample.description);
  assert.equal(result.recommendations[0].productUrl, curatedSample.productUrl);
  assert.equal(result.recommendations[0].scoreBreakdown.context, 80);
  assert.equal(result.groupedRecommendations.length, 1);
});

test('legacy saved previews do not inherit quiz interests without product metadata', () => {
  const result = buildSavedRecommendationResult('legacy-unmatched', {
    preferences: {
      interests: ['Books and Literature'],
      minBudget: 0,
      maxBudget: 2000,
    },
    recommendationsPreview: [
      {
        id: 'not-in-curated-catalogue',
        title: 'Archived Product',
        price: 500,
        productUrl: 'https://www.amazon.in/dp/B000GAWSDG',
      },
    ],
  });

  assert.deepEqual(result.recommendations[0].interests, []);
  assert.deepEqual(result.recommendations[0].matchedInterests, []);
});

test('saved recommendations map legacy occasion scores to context in flat and grouped results', () => {
  const savedProduct = {
    id: 'legacy-score-product',
    title: 'Archived recommendation',
    interests: ['Books and Literature'],
    scoreBreakdown: {
      interest: 90,
      personality: 75,
      occasion: 88,
      budget: 65,
    },
  };
  const result = buildSavedRecommendationResult('legacy-score-shape', {
    preferences: {
      interests: ['Books and Literature'],
      minBudget: 0,
      maxBudget: 2000,
    },
    recommendations: [savedProduct],
    groupedRecommendations: [
      { interest: 'Books and Literature', items: [savedProduct], count: 1 },
    ],
  });
  const expected = {
    interest: 90,
    personality: 75,
    context: 88,
    budget: 65,
  };

  assert.deepEqual(result.recommendations[0].scoreBreakdown, expected);
  assert.deepEqual(result.groupedRecommendations[0].items[0].scoreBreakdown, expected);
});

test('saved recommendations preserve the new context score over any legacy occasion field', () => {
  const result = buildSavedRecommendationResult('new-score-shape', {
    recommendations: [
      {
        id: 'new-score-product',
        title: 'Current recommendation',
        scoreBreakdown: {
          interest: 95,
          personality: 80,
          context: 82,
          occasion: 20,
          budget: 70,
        },
      },
    ],
  });

  assert.deepEqual(result.recommendations[0].scoreBreakdown, {
    interest: 95,
    personality: 80,
    context: 82,
    budget: 70,
  });
});

test('saved recommendations default missing score breakdown fields safely', () => {
  const result = buildSavedRecommendationResult('incomplete-score-shape', {
    recommendations: [
      {
        id: 'partial-score-product',
        title: 'Partially scored recommendation',
        scoreBreakdown: { interest: 60 },
      },
      {
        id: 'missing-score-product',
        title: 'Unscored recommendation',
      },
    ],
  });

  assert.deepEqual(result.recommendations[0].scoreBreakdown, {
    interest: 60,
    personality: 0,
    context: 0,
    budget: 0,
  });
  assert.deepEqual(result.recommendations[1].scoreBreakdown, {
    interest: 0,
    personality: 0,
    context: 0,
    budget: 0,
  });
});
