import { searchFlipkartProducts } from './flipkartAdapter.js';
import { searchShopifyStorefrontProducts } from './shopifyStorefrontAdapter.js';
import { getCuratedProducts } from './firestoreCatalogueService.js';
import { normalizeAndFilterProducts } from './productNormalizer.js';
import {
  computeAiKeywordRelevance,
  matchProductToSingleInterest,
} from '../matching/matchingEngine.js';

export async function discoverProducts(intelligence, preferences, {
  flipkartSearcher = searchFlipkartProducts,
  shopifySearcher = searchShopifyStorefrontProducts,
  curatedProductLoader = getCuratedProducts,
} = {}) {
  const [flipkartRes, shopifyRes, curatedRes] = await Promise.all([
    flipkartSearcher(intelligence, preferences),
    shopifySearcher(intelligence, preferences),
    curatedProductLoader(),
  ]);

  const liveProducts = [
    ...flipkartRes.products,
    ...shopifyRes.products,
  ];
  const budgetValidLive = normalizeAndFilterProducts(liveProducts, preferences.maxBudget);

  // Consult verified curated catalogue when any selected interest has fewer than 4 live matches
  const interests = preferences.interests || [];
  const needsCurated =
    interests.length === 0
      ? budgetValidLive.length < 4
      : interests.some((interest) => {
        const matchesForInterest = budgetValidLive.filter(
          (item) => matchProductToSingleInterest(item, interest, preferences.subInterests) > 0
        );
        return matchesForInterest.length < 4;
      });

  // Prioritize candidates aligning with Gemini keywords & productTypes while keeping live products ahead on ties
  const curatedPrioritized = [...curatedRes.products].sort(
    (a, b) =>
      computeAiKeywordRelevance(b, intelligence).hitCount -
      computeAiKeywordRelevance(a, intelligence).hitCount
  );

  const combined = [...liveProducts, ...curatedPrioritized];
  const normalized = normalizeAndFilterProducts(combined, preferences.maxBudget);
  const aiMatchedCandidateCount = normalized.filter(
    (item) => computeAiKeywordRelevance(item, intelligence).hitCount > 0
  ).length;

  return {
    products: normalized,
    discoveryMeta: {
      providers: [flipkartRes.status, shopifyRes.status],
      curatedFallbackUsed: needsCurated && curatedRes.products.length > 0,
      curatedSource: curatedRes.sourceName,
      totalCandidateCount: normalized.length,
      aiMatchedCandidateCount,
      excludedCounts: normalized.excludedCounts || {
        invalidLink: 0,
        outOfStock: 0,
        overBudget: 0,
        duplicate: 0,
      },
    },
  };
}