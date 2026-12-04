import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidMerchantUrl,
  normalizeAndFilterProducts,
  normalizeImageUrl,
} from '../src/services/products/productNormalizer.js';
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
});
