import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidMerchantUrl,
  normalizeAndFilterProducts,
} from '../src/services/products/productNormalizer.js';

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

