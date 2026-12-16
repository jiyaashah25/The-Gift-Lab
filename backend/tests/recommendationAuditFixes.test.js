import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rankRecommendationsWithFallback,
  scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';

const BEAUTY_PRODUCT = {
  id: 'curated-nykaa-daily-essentials-combo',
  title: 'Nykaa Limited Edition Daily Skincare & Makeup Gift Combo',
  description: 'Curated Nykaa daily beauty gift box combining everyday skincare and makeup essentials.',
  category: 'Beauty & Skincare',
  interests: ['Beauty and Skincare', 'Makeup'],
  personalityTags: ['Stylish', 'Self-care'],
  occasionTags: ['Birthday'],
  relationshipTags: ['Daughter'],
  price: 2623,
  priceStatus: 'indicative',
  currency: 'INR',
  merchant: 'Nykaa',
  productUrl: 'https://www.nykaa.com/nykaa-gifting-daily-essentials/p/29974117',
  imageUrl: 'https://images-static.nykaa.com/media/catalog/product/tr:h-800,w-800/test.jpg',
};

const STATIONERY_PRODUCT = {
  id: 'shopify-chumbak-pencil-case',
  title: 'Fur Storage Box FublUnicorns: Chic & Cozy MultiPurpose Pencil Case',
  description: 'Cozy pencil case and desk storage box.',
  category: 'Books & Stationery',
  interests: ['Books and Stationery'],
  personalityTags: ['Fun'],
  occasionTags: ['Birthday'],
  relationshipTags: ['Daughter'],
  price: 927,
  priceStatus: 'verified',
  currency: 'INR',
  merchant: 'Chumbak',
  productUrl: 'https://www.chumbak.com/products/pencil-case',
  imageUrl: 'https://cdn.shopify.com/test-pencil.jpg',
};

const BASE_PREFERENCES = {
  relationship: 'Daughter',
  gender: 'female',
  ageGroup: 'young_adults',
  occasion: 'Birthday',
  interests: ['Beauty and Skincare'],
  personality: ['Stylish'],
  minBudget: 500,
  maxBudget: 8000,
  allowBroaderSuggestions: false,
};

test('Beauty and Skincare search excludes unrelated Books & Stationery when allowBroaderSuggestions is false', () => {
  const result = rankRecommendationsWithFallback(
    [STATIONERY_PRODUCT],
    BASE_PREFERENCES,
    { keywords: ['skincare gift set', 'makeup organizer'] }
  );
  assert.equal(result.recommendations.length, 0);
  assert.equal(result.fallbackUsed, false);
});

test('Product-specific explanation includes product category and matched AI terms', () => {
  const ranked = scoreAndRankProducts(
    [BEAUTY_PRODUCT],
    BASE_PREFERENCES,
    { keywords: ['skincare gift set', 'makeup'] }
  );
  assert.equal(ranked.length, 1);
  assert.match(ranked[0].matchExplanation, /Beauty & Skincare/i);
  assert.match(ranked[0].matchExplanation, /makeup/i);
  assert.equal(ranked[0].priceStatus, 'indicative');
});

test('Generic beauty product does not qualify as a Collector gift without collector evidence', () => {
  const ranked = scoreAndRankProducts(
    [BEAUTY_PRODUCT],
    { ...BASE_PREFERENCES, interests: ['Collector'] },
    { keywords: ['collector beauty box'] }
  );
  assert.equal(ranked.length, 0);
});

test('Wrong-category product with matching domain keyword in description is excluded when allowBroaderSuggestions is false', () => {
  const wrongCategoryWithKeyword = {
    ...STATIONERY_PRODUCT,
    id: 'stationery-skincare-organizer',
    title: 'Skincare-themed organizer',
    description: 'A cute desk organizer with skincare-themed stickers.',
  };
  const result = rankRecommendationsWithFallback(
    [wrongCategoryWithKeyword],
    BASE_PREFERENCES,
    { keywords: ['skincare'] }
  );
  assert.equal(result.recommendations.length, 0);
  assert.equal(result.fallbackUsed, false);
});

test('allowBroaderSuggestions: true still enables adjacent fallback suggestions', () => {
  const result = rankRecommendationsWithFallback(
    [{ ...BEAUTY_PRODUCT, interests: ['Beauty and Skincare'], category: 'Beauty & Skincare' }],
    { ...BASE_PREFERENCES, interests: ['Fashion and Accessories'], allowBroaderSuggestions: true },
    { keywords: [] }
  );
  assert.ok(result.recommendations.length > 0);
});
