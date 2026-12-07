import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isProductAvailable,
  isValidMerchantUrl,
  isWithinMaxBudget,
  normalizeAndFilterProducts,
  normalizeImageUrl,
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
    },
    {
      id: '2',
      title: 'Casio Watch',
      productUrl: 'https://www.amazon.in/dp/B000GAWSDG?tag=test',
      price: 1895,
      merchant: 'Amazon',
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
