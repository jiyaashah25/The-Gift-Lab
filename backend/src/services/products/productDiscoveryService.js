import { searchAmazonProducts } from './amazonAdapter.js';
import { searchFlipkartProducts } from './flipkartAdapter.js';
import { searchShopifyStorefrontProducts } from './shopifyStorefrontAdapter.js';
import { getCuratedProducts } from './firestoreCatalogueService.js';
import { normalizeAndFilterProducts } from './productNormalizer.js';
import { matchProductToSingleInterest } from '../matching/matchingEngine.js';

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

  const combined = [...liveProducts, ...curatedRes.products];
  const normalized = normalizeAndFilterProducts(combined, preferences.maxBudget);

  return {
    products: normalized,
    discoveryMeta: {
      providers: [amazonRes.status, flipkartRes.status, shopifyRes.status],
      curatedFallbackUsed: usedCuratedFallback,
      curatedSource: curatedRes.sourceName,
      totalCandidateCount: normalized.length,
      excludedCounts: normalized.excludedCounts || {
        invalidLink: 0,
        outOfStock: 0,
        overBudget: 0,
        duplicate: 0,
      },
    },
  };
}
