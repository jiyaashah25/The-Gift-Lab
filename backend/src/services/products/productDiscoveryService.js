import { searchAmazonProducts } from './amazonAdapter.js';
import { searchFlipkartProducts } from './flipkartAdapter.js';
import { searchShopifyStorefrontProducts } from './shopifyStorefrontAdapter.js';
import { getCuratedProducts } from './firestoreCatalogueService.js';
import { normalizeAndFilterProducts } from './productNormalizer.js';
import {
  computeAiKeywordRelevance,
  matchProductToSingleInterest,
} from '../matching/matchingEngine.js';

export async function discoverProducts(intelligence, preferences) {
  const [amazonRes, flipkartRes, shopifyRes] = await Promise.all([
    searchAmazonProducts(intelligence, preferences),
    searchFlipkartProducts(intelligence, preferences),
    searchShopifyStorefrontProducts(intelligence, preferences),
  ]);

  const liveProducts = [
    ...amazonRes.products,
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

  let curatedRes = { products: [], sourceName: null };
  let usedCuratedFallback = false;

  if (needsCurated) {
    curatedRes = await getCuratedProducts();
    usedCuratedFallback = true;
  }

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
      providers: [amazonRes.status, flipkartRes.status, shopifyRes.status],
      curatedFallbackUsed: usedCuratedFallback,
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
