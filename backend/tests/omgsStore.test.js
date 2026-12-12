import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import {
    getProductDeduplicationKeys,
    inferMerchantFromUrl,
    isValidMerchantUrl,
    normalizeProduct,
    SUPPORTED_MERCHANTS,
} from '../src/services/products/productNormalizer.js';
import { validateCatalogueProducts } from '../src/services/products/catalogueValidator.js';

const ENTRY = CURATED_CATALOGUE.find((p) => p.id === 'curated-omgs-jabalpur-travel-photobook');

test('OMGS is a recognised merchant for both domains', () => {
    assert.ok(SUPPORTED_MERCHANTS.includes('OMGS'));
    assert.equal(inferMerchantFromUrl('https://omgs.in/product/jabalpur-india-travel-photo-album/'), 'OMGS');
    assert.equal(inferMerchantFromUrl('https://www.omgs.in/product/jabalpur-india-travel-photo-album/'), 'OMGS');
    assert.equal(isValidMerchantUrl('https://omgs.in/product/jabalpur-india-travel-photo-album/'), true);
});

test('the OMGS photobook entry exists exactly once', () => {
    assert.ok(ENTRY, 'the verified photobook entry must be in the catalogue');
    assert.equal(CURATED_CATALOGUE.filter((p) => p.id === ENTRY.id).length, 1);
});

test('the photobook carries only the facts that were checked on its product page', () => {
    assert.equal(ENTRY.price, 799, 'A5 price shown on the page');
    assert.equal(ENTRY.priceStatus, 'verified');
    assert.equal(ENTRY.currency, 'INR');
    assert.equal(ENTRY.productUrl, 'https://omgs.in/product/jabalpur-india-travel-photo-album/');
    assert.equal(ENTRY.imageUrl, 'https://s.omgs.in/wp-content/uploads/2026/10/1.jpg');
    assert.equal(ENTRY.merchant, 'OMGS');
});

test('the description says the product is made to order with the buyer\u2019s photos', () => {
    assert.match(ENTRY.description, /Made to order/);
    assert.match(ENTRY.description, /upload your own/);
});

test('the photobook is sentimental and selectable in the quiz', () => {
    assert.ok(ENTRY.interests.includes('Personalised Gifts'));
    assert.ok(ENTRY.giftingIntentTags.includes('sentimental'));
    assert.ok(ENTRY.giftingIntentTags.includes('keepsakes'));
});

test('the photobook never gains romantic or intimate classification', () => {
    const trusted = ['romantic', 'couple gifts', 'intimate'];
    for (const tag of trusted) assert.ok(!ENTRY.giftingIntentTags.includes(tag), `must not carry ${tag}`);
    assert.ok(!ENTRY.occasionTags.includes("Valentine's Day"));
});

test('the entry passes the catalogue validator and the normalizer', () => {
    const report = validateCatalogueProducts([ENTRY]);
    assert.equal(report.valid, true, JSON.stringify(report.errors));
    const normalized = normalizeProduct(ENTRY);
    assert.ok(normalized, 'normalizer must keep the entry');
    assert.equal(normalized.merchant, 'OMGS');
    assert.ok(getProductDeduplicationKeys(normalized).length > 0);
});