import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { discoverProducts } from '../src/services/products/productDiscoveryService.js';

test('discovery includes curated catalogue products alongside live results and deduplicates overlap', async () => {
  const liveCandidate = { ...CURATED_CATALOGUE[0], source: 'flipkart-api' };
  let catalogueLoaded = false;

  const result = await discoverProducts(
    { keywords: [], productTypes: [] },
    {
      interests: ['Books and Literature'],
      subInterests: [],
      maxBudget: 100000,
    },
    {
      flipkartSearcher: async () => ({
        products: [liveCandidate],
        status: { provider: 'flipkart', configured: true, used: true },
      }),
      shopifySearcher: async () => ({
        products: [],
        status: { provider: 'shopify-storefront', configured: true, used: false },
      }),
      curatedProductLoader: async () => {
        catalogueLoaded = true;
        return { products: CURATED_CATALOGUE, sourceName: 'curated-local-verified' };
      },
    }
  );

  assert.equal(catalogueLoaded, true);
  assert.equal(result.products.length, CURATED_CATALOGUE.length);
  assert.equal(result.discoveryMeta.curatedFallbackUsed, true);
  assert.equal(result.discoveryMeta.curatedSource, 'curated-local-verified');
  assert.equal(Object.hasOwn(result.discoveryMeta, 'curatedCatalogueIncluded'), false);
  assert.equal(result.products[0].source, 'flipkart-api');
  assert.equal(result.products.filter((product) => product.id === liveCandidate.id).length, 1);
});
