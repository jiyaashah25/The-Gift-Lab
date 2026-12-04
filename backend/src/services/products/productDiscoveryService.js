import { searchAmazonProducts } from './amazonAdapter.js';
import { searchFlipkartProducts } from './flipkartAdapter.js';
import { getCuratedProducts } from './firestoreCatalogueService.js';
import { normalizeAndFilterProducts } from './productNormalizer.js';

export async function discoverProducts(intelligence, preferences) {
  const [amazonRes, flipkartRes] = await Promise.all([
    searchAmazonProducts(intelligence, preferences),
    searchFlipkartProducts(intelligence, preferences),
  ]);

  const liveProducts = [...amazonRes.products, ...flipkartRes.products];

  // Consult verified curated catalogue when live APIs return fewer than 4 items per selected interest
  const targetMinLive = Math.max(4, preferences.interests.length * 4);
  let curatedRes = { products: [], sourceName: null };
  let usedCuratedFallback = false;

  if (liveProducts.length < targetMinLive) {
    curatedRes = await getCuratedProducts();
    usedCuratedFallback = true;
  }

  const combined = [...liveProducts, ...curatedRes.products];
  const normalized = normalizeAndFilterProducts(combined, preferences.maxBudget);

  return {
    products: normalized,
    discoveryMeta: {
      providers: [amazonRes.status, flipkartRes.status],
      curatedFallbackUsed: usedCuratedFallback,
      curatedSource: curatedRes.sourceName,
      totalCandidateCount: normalized.length,
    },
  };
}
