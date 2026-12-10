import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_MERCHANTS,
  inferMerchantFromUrl,
  isValidMerchantUrl,
  normalizeProduct,
} from '../src/services/products/productNormalizer.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { wishlistItemSchema } from '../src/models/schemas.js';
import { matchProductToSingleInterest } from '../src/services/matching/matchingEngine.js';

test('SUPPORTED_MERCHANTS includes Amazon, Flipkart, and expanded Indian retail stores', () => {
  const expected = [
    'Amazon',
    'Flipkart',
    'Myntra',
    'Nykaa',
    'Ajio',
    'Croma',
    'Decathlon',
    'Tata CLiQ',
    'Ferns N Petals',
    'IGP',
    'Chumbak',
    'boAt',
    'GIVA',
    'The June Shop',
    'Crossword',
    'Hamleys',
    'Pepperfry',
    'Ugaoo',
    'Vahdam',
    'Heads Up For Tails',
    'LEGO',
    'Meesho',
    'Westside',
    'H&M',
    'Tira',
    'Savana',
    'Blue Tokai',
    'Sleepy Owl',
    'Snitch',
    'Mokobara',
    'Bombay Shaving Company',
    'Mamaearth',
    'Curated',
  ];
  for (const merchant of expected) {
    assert.ok(SUPPORTED_MERCHANTS.includes(merchant), `Missing merchant ${merchant}`);
  }
});

test('isValidMerchantUrl and inferMerchantFromUrl support all configured Indian marketplaces', () => {
  const validCases = [
    ['https://www.amazon.in/dp/B00LZPQNZ0', 'Amazon'],
    ['https://www.flipkart.com/sample/p/itm123', 'Flipkart'],
    ['https://www.myntra.com/watches/titan/123/buy', 'Myntra'],
    ['https://www.nykaa.com/nykaa-gifting-daily-essentials/p/29974117', 'Nykaa'],
    ['https://www.ajio.com/sample-product/p/123', 'Ajio'],
    ['https://www.croma.com/sample-product/p/123', 'Croma'],
    ['https://www.decathlon.in/p/backpack-mh100-35l/2774031', 'Decathlon'],
    ['https://www.tatacliq.com/sample/p-mp0000001', 'Tata CLiQ'],
    ['https://www.fnp.com/gift/personalised-rotating-photo-frame-n-plant', 'Ferns N Petals'],
    ['https://www.igp.com/p-sample-gift-123', 'IGP'],
    ['https://www.chumbak.com/products/vintage-chumbak-jungle-apple-digital-watch', 'Chumbak'],
    ['https://www.boat-lifestyle.com/products/boat-lunar-discovery-pro-2-smartwatch', 'boAt'],
    ['https://www.giva.co/products/dual-tone-glittering-ring', 'GIVA'],
    ['https://thejuneshop.com/products/couples-anniversary-photo-book', 'The June Shop'],
    ['https://www.crossword.in/products/angels-demons-1', 'Crossword'],
    ['https://www.hamleys.in/product/sample-toy', 'Hamleys'],
    ['https://www.pepperfry.com/product/sample-lamp.html', 'Pepperfry'],
    ['https://www.ugaoo.com/products/aquarius-watering-can-1-5l', 'Ugaoo'],
    ['https://www.vahdam.in/products/immunity-wellness-trio', 'Vahdam'],
    ['https://headsupfortails.com/products/trixie-premium-catnip-20-g', 'Heads Up For Tails'],
    ['https://www.lego.com/en-in/product/orchid-10311', 'LEGO'],
    ['https://www.meesho.com/sample-gift/p/12345', 'Meesho'],
    ['https://www.westside.com/products/studiowest-gift-set', 'Westside'],
    ['https://www2.hm.com/en_in/productpage.12345.html', 'H&M'],
    ['https://www.tirabeauty.com/product/sample-skincare-123', 'Tira'],
    ['https://www.savana.com/details/sample-bag-123', 'Savana'],
    ['https://www.bluetokaicoffee.com/products/vienna-roast', 'Blue Tokai'],
    ['https://sleepyowl.co/products/cold-brew-bags', 'Sleepy Owl'],
    ['https://www.snitch.co.in/products/linen-shirt', 'Snitch'],
    ['https://mokobara.com/products/the-cabin-luggage', 'Mokobara'],
    ['https://bombayshavingcompany.com/products/beard-kit', 'Bombay Shaving Company'],
    ['https://www.mamaearth.in/product/vitamin-c-face-wash', 'Mamaearth'],
  ];

  for (const [url, expectedMerchant] of validCases) {
    assert.equal(isValidMerchantUrl(url), true, `Expected valid merchant URL: ${url}`);
    assert.equal(inferMerchantFromUrl(url), expectedMerchant);
  }

  assert.equal(isValidMerchantUrl('http://www.nykaa.com/p/123'), false);
  assert.equal(isValidMerchantUrl('https://untrusted-example.com/product/123'), false);
});

test('wishlistItemSchema validates wishlist payloads for new merchants', () => {
  for (const [merchant, url] of [
    ['Chumbak', 'https://www.chumbak.com/products/jaipur-backyard-tea-time-gift-set-set-of-3'],
    ['The June Shop', 'https://thejuneshop.com/products/couples-anniversary-photo-book'],
    ['Nykaa', 'https://www.nykaa.com/nykaa-gifting-daily-essentials/p/29974117'],
    ['Meesho', 'https://www.meesho.com/sample-gift/p/12345'],
    ['Westside', 'https://www.westside.com/products/studiowest-gift-set'],
    ['H&M', 'https://www2.hm.com/en_in/productpage.12345.html'],
    ['Tira', 'https://www.tirabeauty.com/product/sample-skincare-123'],
    ['Savana', 'https://www.savana.com/details/sample-bag-123'],
  ]) {
    const parsed = wishlistItemSchema.parse({
      productId: `test-${merchant.toLowerCase()}`,
      title: `Sample ${merchant} Gift`,
      description: 'Verified multi-store item',
      imageUrl: 'https://cdn.shopify.com/s/files/1/0601/1093/0098/files/1_0ab4ce90-99be-4838-b623-5132aaf89f6e.jpg',
      price: 1499,
      priceStatus: 'indicative',
      currency: 'INR',
      merchant,
      productUrl: url,
      category: 'Gift',
    });
    assert.equal(parsed.merchant, merchant);
  }
});

test('all CURATED_CATALOGUE items normalize cleanly and pass interest matching', () => {
  const merchantsPresent = new Set();
  for (const raw of CURATED_CATALOGUE) {
    const normalized = normalizeProduct(raw);
    assert.ok(normalized, `Failed to normalize curated item: ${raw.id}`);
    // Products with a supplied HTTPS image must normalize to a marketplace image.
    // Products without one (for example the Decathlon items) must use the placeholder fallback.
    const hasSuppliedImage = typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith('https://');
    if (hasSuppliedImage) {
      assert.equal(normalized.imageType, 'marketplace', `Expected marketplace photo for ${raw.id}`);
    } else {
      assert.equal(normalized.imageType, 'placeholder', `Expected placeholder for ${raw.id} with no supplied image`);
      assert.equal(normalized.imageUrl, '/assets/gifts/placeholder.svg');
    }
    assert.ok(normalized.productUrl.startsWith('https://'));
    assert.ok(normalized.price > 0);
    merchantsPresent.add(normalized.merchant);

    const primaryInterest = normalized.interests[0];
    assert.equal(
      matchProductToSingleInterest(normalized, primaryInterest) > 0,
      true,
      `Expected ${raw.id} (${normalized.merchant}) to match its primary interest "${primaryInterest}"`
    );
  }

  for (const expectedStore of ['Amazon', 'Flipkart', 'Chumbak', 'Ugaoo', 'GIVA', 'Heads Up For Tails', 'Crossword', 'boAt', 'Nykaa']) {
    assert.ok(merchantsPresent.has(expectedStore), `Expected curated catalogue products for ${expectedStore}`);
  }
});