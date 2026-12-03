import { searchAmazonProducts } from './amazonAdapter.js';
import { searchFlipkartProducts } from './flipkartAdapter.js';
import { getCuratedProducts } from './firestoreCatalogueService.js';
import { normalizeAndFilterProducts } from './productNormalizer.js';

export async function discoverProducts(keywords, preferences) {
  const [amazonRes, flipkartRes] = await Promise.all([
    searchAmazonProducts(keywords, preferences),
    searchFlipkartProducts(keywords, preferences),
  ]);

  const liveProducts = [...amazonRes.products, ...flipkartRes.products];

  // Always consult verified curated catalogue as fallback (or supplement when live APIs return fewer than 4 items)
  let curatedRes = { products: [], sourceName: null };
  let usedCuratedFallback = false;

  if (liveProducts.length < 4) {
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

