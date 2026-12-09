import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isProductAvailable,
  isValidMerchantUrl,
  isWithinMaxBudget,
  getProductDeduplicationKeys,
  normalizeAndFilterProducts,
  normalizeImageUrl,
  normalizeProduct,
} from '../src/services/products/productNormalizer.js';
import { sanitizeAiIntelligence } from '../src/services/gemini/geminiService.js';
import { wishlistItemSchema } from '../src/models/schemas.js';

test('isValidMerchantUrl accepts verified Amazon/Flipkart HTTPS URLs and rejects invalid ones', () => {
  assert.equal(isValidMerchantUrl('https://www.amazon.in/dp/B000GAWSDG'), true);
  assert.equal(
    isValidMerchantUrl('https://www.flipkart.com/minimalist-dry-skincare-kit/p/itm2dfba986e680a'),
    true
  );
  assert.equal(isValidMerchantUrl('http://www.amazon.in/dp/B000GAWSDG'), false);
  assert.equal(isValidMerchantUrl('https://fake-gift-shop.example.com/item'), false);
  assert.equal(isValidMerchantUrl('not-a-url'), false);
});

test('normalizeImageUrl preserves valid URLs/assets and falls back gracefully on invalid ones', () => {
  assert.deepEqual(normalizeImageUrl('https://m.media-amazon.com/images/I/test.jpg'), {
    imageUrl: 'https://m.media-amazon.com/images/I/test.jpg',
    imageType: 'marketplace',
  });
  assert.deepEqual(normalizeImageUrl('/assets/gifts/coffee-food.svg'), {
    imageUrl: '/assets/gifts/coffee-food.svg',
    imageType: 'category-illustration',
  });
  assert.deepEqual(normalizeImageUrl('not-a-valid-image'), {
    imageUrl: '/assets/gifts/placeholder.svg',
    imageType: 'placeholder',
  });
});

test('wishlistItemSchema accepts both curated /assets paths and https image URLs', () => {
  const validCurated = wishlistItemSchema.safeParse({
    productId: 'curated-parker-jotter',
    title: 'Parker Jotter Pen',
    imageUrl: '/assets/gifts/books-stationery.svg',
    price: 499,
    priceStatus: 'indicative',
    currency: 'INR',
    merchant: 'Amazon',
    productUrl: 'https://www.amazon.in/dp/B0013NEYBW',
    category: 'Stationery & Writing',
  });
  assert.equal(validCurated.success, true);

  const validMarketplace = wishlistItemSchema.safeParse({
    productId: 'amz-123',
    title: 'Sample Product',
    imageUrl: 'https://m.media-amazon.com/images/I/sample.jpg',
    price: 999,
    priceStatus: 'verified',
    currency: 'INR',
    merchant: 'Amazon',
    productUrl: 'https://www.amazon.in/dp/B0013NEYBW',
    category: 'Tech',
  });
  assert.equal(validMarketplace.success, true);
});

test('normalizeAndFilterProducts deduplicates and filters out over-budget or invalid listings', () => {
  const input = [
    {
      id: '1',
      title: 'Casio Watch',
      productUrl: 'https://www.amazon.in/dp/B000GAWSDG',
      price: 1895,
      merchant: 'Amazon',
      source: 'flipkart-api',
    },
    {
      id: '2',
      title: 'Casio Watch',
      productUrl: 'https://www.amazon.in/dp/B000GAWSDG?tag=test',
      price: 1895,
      merchant: 'Amazon',
      source: 'curated-catalogue',
    },
    {
      id: '3',
      title: 'Expensive Item',
      productUrl: 'https://www.amazon.in/dp/B09V7WS4PP',
      price: 15000,
      merchant: 'Amazon',
    },
    {
      id: '4',
      title: 'Invalid URL Item',
      productUrl: 'https://unknown-site.test/product',
      price: 500,
      merchant: 'Unknown',
    },
  ];

  const output = normalizeAndFilterProducts(input, 5000);
  assert.equal(output.length, 1);
  assert.equal(output[0].title, 'Casio Watch');
  assert.deepEqual(output.excludedCounts, {
    invalidLink: 1,
    outOfStock: 0,
    overBudget: 1,
    duplicate: 1,
  });
});

test('normalizeProduct preserves explicit gender and gifting-intent metadata', () => {
  const normalized = normalizeProduct({
    id: 'metadata-preserved',
    title: 'Personalized Keepsake Book',
    description: 'A custom photo keepsake.',
    productUrl: 'https://www.amazon.in/dp/B000GAWSDG',
    price: 1200,
    imageUrl: '/assets/gifts/books.svg',
    genderTags: ['unisex'],
    giftingIntentTags: ['personalized', 'keepsakes'],
  });

  assert.deepEqual(normalized.genderTags, ['unisex']);
  assert.deepEqual(normalized.giftingIntentTags, ['personalized', 'keepsakes']);
});

test('normalization preserves marketplace identity fields and never infers verified price status', () => {
  const normalized = normalizeProduct({
    id: 'catalogue-product-identity',
    title: 'Sony WH-1000XM5 Wireless Headphones',
    description: 'Wireless noise-cancelling headphones.',
    productUrl: 'https://www.amazon.in/dp/B09XS7JWHH',
    price: 24999,
    priceStatus: 'indicative',
    merchant: 'Amazon',
    source: 'curated-catalogue',
    marketplaceId: 'B09XS7JWHH',
    sourceProductId: 'partner-feed-product-42',
    canonicalProductId: 'sony-wh1000xm5',
    brand: 'Sony',
    model: 'WH-1000XM5',
    gtin: '0123456789012',
    sku: 'WH1000XM5-B',
    productIdentity: { model: 'WH-1000XM5', mpn: 'WH1000XM5/B' },
  });

  assert.equal(normalized.priceStatus, 'indicative');
  assert.equal(normalized.source, 'curated-catalogue');
  assert.equal(normalized.marketplaceId, 'B09XS7JWHH');
  assert.equal(normalized.sourceProductId, 'partner-feed-product-42');
  assert.equal(normalized.canonicalProductId, 'sony-wh1000xm5');
  assert.equal(normalized.brand, 'Sony');
  assert.equal(normalized.model, 'WH-1000XM5');
  assert.equal(normalized.gtin, '0123456789012');
  assert.equal(normalized.sku, 'WH1000XM5-B');
  assert.deepEqual(normalized.productIdentity, { model: 'WH-1000XM5', mpn: 'WH1000XM5/B' });
  const identityKeys = getProductDeduplicationKeys(normalized);
  assert.ok(identityKeys.includes('gtin:0123456789012'));
  assert.ok(identityKeys.includes('marketplace-id:amazon:b09xs7jwhh'));
  assert.ok(identityKeys.includes('marketplace-id:amazon:partner-feed-product-42'));
  assert.ok(identityKeys.includes('brand-sku:sony:wh1000xm5b'));

  const unlabelledPrice = normalizeProduct({
    title: 'Parker Jotter Standard Stainless Steel Ballpoint Pen',
    productUrl: 'https://www.amazon.in/dp/B00LZPQNZ0',
    price: 499,
  });
  assert.equal(unlabelledPrice.priceStatus, 'indicative');
  assert.equal(Object.hasOwn(unlabelledPrice, 'marketplaceId'), false);
  assert.equal(Object.hasOwn(unlabelledPrice, 'productIdentity'), false);
});

test('deduplication recognizes the same brand SKU across different merchant URLs', () => {
  const firstKeys = getProductDeduplicationKeys({
    title: 'Sony headphones listing',
    brand: 'Sony',
    sku: 'WH-1000XM5',
    merchant: 'Amazon',
    productUrl: 'https://www.amazon.in/dp/B09XS7JWHH',
  });
  const secondKeys = getProductDeduplicationKeys({
    title: 'WH1000XM5 wireless headset',
    brand: 'SONY',
    sku: 'wh-1000xm5',
    merchant: 'Flipkart',
    productUrl: 'https://www.flipkart.com/sony-wh1000xm5/p/itm123456789',
  });

  assert.ok(firstKeys.some((key) => secondKeys.includes(key)));
  assert.ok(firstKeys.includes('brand-sku:sony:wh1000xm5'));
});

test('deduplication keys do not treat matching marketplace and source IDs as a self-duplicate', () => {
  const keys = getProductDeduplicationKeys({
    id: 'shopify-chumbak-123',
    title: 'Chumbak Product',
    merchant: 'Chumbak',
    marketplaceId: 123,
    sourceProductId: 123,
    productUrl: 'https://www.chumbak.com/products/chumbak-product',
  });

  assert.equal(new Set(keys).size, keys.length);
  assert.equal(keys.filter((key) => key === 'marketplace-id:chumbak:123').length, 1);
});

test('normalization rejects blank titles and invalid max budgets while keeping cheaper options', () => {
  assert.equal(
    normalizeProduct({
      title: '   ',
      productUrl: 'https://www.amazon.in/dp/B000GAWSDG',
      price: 1200,
    }),
    null
  );
  assert.equal(isWithinMaxBudget({ price: 1000 }, 0), false);
  assert.equal(isWithinMaxBudget({ price: 1000 }, Number.NaN), false);

  const cheaperOptions = normalizeAndFilterProducts(
    [
      {
        id: 'under-minimum',
        title: 'Budget Alternative',
        productUrl: 'https://www.amazon.in/dp/B000GAWSDG',
        price: 250,
      },
      {
        id: 'over-maximum',
        title: 'Over Budget',
        productUrl: 'https://www.amazon.in/dp/B00LZPQNZ0',
        price: 1001,
      },
    ],
    1000
  );

  assert.deepEqual(cheaperOptions.map((product) => product.id), ['under-minimum']);
  assert.equal(cheaperOptions.excludedCounts.overBudget, 1);
});

test('link validation rejects search/homepage URLs, availability check rejects out_of_stock, and budget rejects null/over-budget', () => {
  assert.equal(isValidMerchantUrl('https://www.amazon.in/'), false);
  assert.equal(isValidMerchantUrl('https://www.amazon.in/s?k=watch'), false);
  assert.equal(isValidMerchantUrl('https://www.flipkart.com/search?q=watch'), false);

  assert.equal(isProductAvailable({ availability: 'in_stock' }), true);
  assert.equal(isProductAvailable({ availability: 'out_of_stock' }), false);
  assert.equal(isProductAvailable({ availability: 'check_merchant', inStock: false }), false);

  assert.equal(isWithinMaxBudget({ price: 2500 }, 3000), true);
  assert.equal(isWithinMaxBudget({ price: 3500 }, 3000), false);
  assert.equal(isWithinMaxBudget({ price: null }, 3000), false);

  const filtered = normalizeAndFilterProducts(
    [
      {
        id: 'ok-1',
        title: 'Valid In-Stock Item',
        productUrl: 'https://www.amazon.in/dp/B000GAWSDG',
        price: 1200,
        availability: 'in_stock',
      },
      {
        id: 'oos-1',
        title: 'Out Of Stock Item',
        productUrl: 'https://www.amazon.in/dp/B00LZPQNZ0',
        price: 1200,
        availability: 'out_of_stock',
      },
      {
        id: 'no-price-1',
        title: 'Unpriced Item',
        productUrl: 'https://www.amazon.in/dp/1847941834',
        price: null,
        priceStatus: 'unavailable',
      },
      {
        id: 'search-link-1',
        title: 'Search Link Item',
        productUrl: 'https://www.amazon.in/s?k=book',
        price: 500,
      },
    ],
    2000
  );

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'ok-1');
  assert.deepEqual(filtered.excludedCounts, {
    invalidLink: 1,
    outOfStock: 1,
    overBudget: 1,
    duplicate: 0,
  });
});

test('sanitizeAiIntelligence strips invented URLs/prices/ASINs and limits non-broad categories to selected interests', () => {
  const sanitized = sanitizeAiIntelligence(
    {
      categories: ['Gaming', 'Unrelated Kitchen'],
      productTypes: ['gaming mouse', 'https://www.amazon.in/dp/B09FAKE123', '₹2999 headset'],
      keywords: ['wireless gaming mouse', 'https://fake.example/deal'],
      keywordsByInterest: {
        Gaming: ['wireless gaming mouse', 'Rs. 1500 controller'],
      },
      considerations: ['Keep within budget'],
      reasoning: 'Matches gaming preferences.',
    },
    { interests: ['Gaming'], allowBroaderSuggestions: false }
  );

  assert.deepEqual(sanitized.categories, ['Gaming']);
  assert.deepEqual(sanitized.productTypes, ['gaming mouse']);
  assert.deepEqual(sanitized.keywordsByInterest.Gaming, ['wireless gaming mouse']);
  assert.deepEqual(sanitized.keywords, ['wireless gaming mouse']);
});
