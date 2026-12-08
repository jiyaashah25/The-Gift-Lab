import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { scoreAndRankProducts, matchProductToSingleInterest } from '../src/services/matching/matchingEngine.js';
import { searchFlipkartProducts } from '../src/services/products/flipkartAdapter.js';

test('Flipkart results keep quiz preferences out of product metadata', async () => {
  const originalFetch = globalThis.fetch;
  const originalAffiliate = { ...env.flipkart };
  env.flipkart.affiliateId = 'test-affiliate';
  env.flipkart.affiliateToken = 'test-token';

  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      products: [
        {
          productBaseInfoV1: {
            productId: 'charger-1',
            productBrand: 'Anker',
            title: 'USB-C Fast Wall Charger',
            productDescription: 'Compact charging adapter for phones.',
            categoryPath: 'Electronics > Accessories > USB Chargers',
            productUrl: 'https://www.flipkart.com/usb-c-fast-wall-charger/p/itm123456789abcd',
            flipkartSpecialPrice: { amount: 999 },
            imageUrls: { '800x800': 'https://rukminim1.flixcart.com/image/800/800/charger.jpg' },
            inStock: true,
          },
        },
      ],
    }),
  });

  try {
    const preferences = {
      interests: ['Books and Literature'],
      personality: ['Sentimental'],
      relationship: 'Husband',
      occasion: 'Wedding',
      minBudget: 500,
      maxBudget: 8000,
    };
    const { products, status } = await searchFlipkartProducts(
      { keywordsByInterest: { 'Books and Literature': ['book gift'] } },
      preferences
    );

    assert.equal(status.used, true);
    assert.equal(products.length, 1);
    const [product] = products;
    assert.equal(product.category, 'USB Chargers');
    assert.equal(product.marketplaceId, 'charger-1');
    assert.equal(product.sourceProductId, 'charger-1');
    assert.equal(product.brand, 'Anker');
    assert.equal(product.source, 'flipkart-api');
    assert.equal(product.description, 'Compact charging adapter for phones.');
    assert.deepEqual(product.interests, []);
    assert.deepEqual(product.personalityTags, []);
    assert.deepEqual(product.occasionTags, []);
    assert.deepEqual(product.relationshipTags, []);
    assert.equal(matchProductToSingleInterest(product, 'Books and Literature'), 0);
    assert.deepEqual(scoreAndRankProducts(products, preferences), []);
  } finally {
    globalThis.fetch = originalFetch;
    env.flipkart.affiliateId = originalAffiliate.affiliateId;
    env.flipkart.affiliateToken = originalAffiliate.affiliateToken;
  }
});
