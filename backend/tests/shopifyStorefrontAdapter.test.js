import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOPIFY_STORES,
  clearShopifyCache,
  mapShopifyProductToGift,
  searchShopifyStorefrontProducts,
} from '../src/services/products/shopifyStorefrontAdapter.js';
import { normalizeProduct } from '../src/services/products/productNormalizer.js';

const sampleStoreConfig = SHOPIFY_STORES.find((s) => s.merchant === 'Chumbak');

test('mapShopifyProductToGift converts Shopify JSON into verified marketplace product', () => {
  const mapped = mapShopifyProductToGift(
    {
      id: 987654,
      vendor: 'Chumbak',
      title: 'Chumbak Hibiscus Enamel Tea Kettle',
      handle: 'hibiscus-enamel-tea-kettle',
      product_type: 'Kitchen & Tea',
      tags: ['Tea', 'Gift'],
      body_html: '<p>Handcrafted <strong>floral kettle</strong> for chai lovers.</p>',
      variants: [{ price: '2499.00', available: true, sku: 'CHK-KETTLE-1', barcode: '8901234567890' }],
      images: [{ src: 'http://cdn.shopify.com/s/files/sample-kettle.jpg' }],
    },
    sampleStoreConfig,
    '2026-12-07'
  );

  assert.ok(mapped);
  assert.equal(mapped.merchant, 'Chumbak');
  assert.equal(mapped.price, 2499);
  assert.equal(mapped.priceStatus, 'verified');
  assert.equal(mapped.marketplaceId, 987654);
  assert.equal(mapped.sourceProductId, 987654);
  assert.equal(mapped.brand, 'Chumbak');
  assert.equal(mapped.sku, 'CHK-KETTLE-1');
  assert.equal(mapped.gtin, '8901234567890');
  assert.equal(mapped.imageType, 'marketplace');
  assert.equal(mapped.imageUrl, 'https://cdn.shopify.com/s/files/sample-kettle.jpg');
  assert.equal(mapped.productUrl, 'https://www.chumbak.com/products/hibiscus-enamel-tea-kettle');
  assert.ok(mapped.interests.includes('Coffee and Tea'));
  assert.deepEqual(mapped.genderTags, []);
  assert.equal(mapped.description, 'Handcrafted floral kettle for chai lovers.');
  assert.ok(normalizeProduct(mapped));
  assert.equal(mapped.interests.includes('Home Decor'), false);
});

test('mapShopifyProductToGift infers gender tags from explicit Shopify listing metadata', () => {
  const giva = SHOPIFY_STORES.find((store) => store.merchant === 'GIVA');
  const mapped = mapShopifyProductToGift(
    {
      id: 987655,
      title: 'Silver Bloom Pearl Anklet',
      handle: 'silver-bloom-pearl-anklet',
      product_type: 'Anklets',
      tags: ['Women', 'Pearl'],
      body_html: '<p>925 sterling silver anklet with pearl accents.</p>',
      variants: [{ price: '1999.00', available: true }],
      images: [{ src: 'https://cdn.shopify.com/s/files/sample-anklet.jpg' }],
    },
    giva,
    '2026-12-07'
  );

  assert.deepEqual(mapped.genderTags, ['female']);
});

test('mapShopifyProductToGift filters out promo bundles, gift cards, and imageless products', () => {
  assert.equal(
    mapShopifyProductToGift(
      {
        id: 1,
        title: 'Buy 5 @ 999',
        handle: 'buy-5-999',
        variants: [{ price: '999.00', available: true }],
        images: [],
      },
      sampleStoreConfig
    ),
    null
  );

  assert.equal(
    mapShopifyProductToGift(
      {
        id: 2,
        title: 'Chumbak Digital Gift Card',
        handle: 'gift-card',
        variants: [{ price: '1000.00', available: true }],
        images: [{ src: 'https://cdn.shopify.com/card.jpg' }],
      },
      sampleStoreConfig
    ),
    null
  );
});

test('searchShopifyStorefrontProducts fetches, filters by interest, caches, and handles partial store failures', async () => {
  clearShopifyCache();
  let fetchCalls = 0;

  const mockFetch = async (url) => {
    fetchCalls += 1;
    if (url.includes('vahdam.in')) {
      return { ok: false, status: 429, headers: { get: () => 'text/html' } };
    }
    if (url.includes('giva.co')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json; charset=utf-8' },
        json: async () => ({
          products: [
            {
              id: 111,
              title: 'GIVA Sterling Silver Minimal Ring',
              handle: 'sterling-silver-minimal-ring',
              product_type: 'Ring',
              tags: ['Ring', 'Silver'],
              body_html: '<p>Fine sterling silver ring</p>',
              variants: [{ price: '1999.00', available: true }],
              images: [{ src: 'https://cdn.shopify.com/giva-ring.jpg' }],
            },
          ],
        }),
      };
    }
    if (url.includes('crossword.in')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json; charset=utf-8' },
        json: async () => ({
          products: [
            {
              id: 222,
              title: 'Atomic Mystery Paperback Novel',
              handle: 'atomic-mystery-paperback-novel',
              product_type: 'Book',
              tags: ['Fiction'],
              body_html: '<p>Gripping mystery book</p>',
              variants: [{ price: '499.00', available: true }],
              images: [{ src: 'https://cdn.shopify.com/book.jpg' }],
            },
          ],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ products: [] }),
    };
  };

  const first = await searchShopifyStorefrontProducts(
    {},
    { interests: ['Jewellery'] },
    { fetchImpl: mockFetch }
  );

  assert.equal(first.status.provider, 'shopify-storefront');
  assert.equal(first.status.used, true);
  assert.equal(first.status.activeStores, SHOPIFY_STORES.length - 1);
  assert.equal(first.products.length, 1);
  assert.equal(first.products[0].merchant, 'GIVA');
  assert.equal(fetchCalls, SHOPIFY_STORES.length);

  // Second request within TTL reuses cached store feeds without extra HTTP calls
  const second = await searchShopifyStorefrontProducts(
    {},
    { interests: ['Books and Literature'] },
    { fetchImpl: mockFetch }
  );
  assert.equal(fetchCalls, SHOPIFY_STORES.length);
  assert.equal(second.products.length, 1);
  assert.equal(second.products[0].merchant, 'Crossword');

  // Intelligence prioritizes matching Shopify candidates and tracks aiMatchedCount
  const third = await searchShopifyStorefrontProducts(
    {
      categories: ['Books and Literature'],
      productTypes: ['Mystery Paperback'],
      keywords: ['mystery'],
      keywordsByInterest: { 'Books and Literature': ['mystery'] },
    },
    { interests: ['Books and Literature'] },
    { fetchImpl: mockFetch }
  );
  assert.equal(third.status.aiMatchedCount, 1);
  assert.equal(third.products[0].merchant, 'Crossword');

  clearShopifyCache();
});

test('mapShopifyProductToGift exposes discount info and deduplicated multi-image gallery array', () => {
  const store = SHOPIFY_STORES.find((s) => s.merchant === 'GIVA');
  const mapped = mapShopifyProductToGift(
    {
      id: 42,
      handle: 'silver-ring',
      title: 'Silver Ring',
      body_html: '<p>Pretty ring</p>',
      variants: [{ price: '750.00', compare_at_price: '1000.00', available: true }],
      images: [
        { src: 'http://cdn.example.com/a.jpg' },
        { src: 'http://cdn.example.com/b.jpg' },
        { src: 'https://cdn.example.com/c.jpg' },
        { src: 'https://cdn.example.com/b.jpg' },
      ],
    },
    store
  );
  assert.equal(mapped.price, 750);
  assert.equal(mapped.compareAtPrice, 1000);
  assert.equal(mapped.discountPercent, 25);
  assert.equal(mapped.secondaryImageUrl, 'https://cdn.example.com/b.jpg');
  assert.deepEqual(mapped.images, [
    'https://cdn.example.com/a.jpg',
    'https://cdn.example.com/b.jpg',
    'https://cdn.example.com/c.jpg',
  ]);

  const normalized = normalizeProduct(mapped);
  assert.deepEqual(normalized.images, mapped.images);

  const noDiscount = mapShopifyProductToGift(
    {
      id: 43,
      handle: 'silver-ring-2',
      title: 'Silver Ring Two',
      variants: [{ price: '750.00', compare_at_price: null, available: true }],
      images: [{ src: 'https://cdn.example.com/a.jpg' }],
    },
    store
  );
  assert.equal(noDiscount.compareAtPrice, null);
  assert.equal(noDiscount.discountPercent, null);
  assert.equal(noDiscount.secondaryImageUrl, null);
  assert.deepEqual(noDiscount.images, ['https://cdn.example.com/a.jpg']);

  const soldOut = mapShopifyProductToGift(
    {
      id: 44,
      handle: 'sold-out-ring',
      title: 'Sold Out Silver Ring',
      variants: [{ price: '999.00', available: false }],
      images: [{ src: 'https://cdn.example.com/a.jpg' }],
    },
    store
  );
  assert.equal(soldOut, null);
});

test('mapShopifyProductToGift admits gaming, fitness, photography, stationery and anime products', () => {
  const store = SHOPIFY_STORES.find((s) => s.merchant === 'Crossword');
  const base = {
    handle: 'sample',
    variants: [{ price: '999.00', available: true }],
    images: [{ src: 'https://cdn.shopify.com/s/files/sample.jpg' }],
  };
  const cases = [
    ['Pro Gaming Gamepad', 'Gaming'],
    ['Cork Yoga Mat 6mm', 'Fitness and Sports'],
    ['Instax Mini Instant Camera', 'Photography'],
    ['Hardbound Ruled Notebook', 'Stationery'],
    ['Naruto Action Figure', 'Anime and Pop Culture'],
  ];
  for (const [title, interest] of cases) {
    const mapped = mapShopifyProductToGift({ ...base, id: title, title }, store, '2026-12-08');
    assert.ok(mapped, `${title} should be admitted`);
    assert.ok(mapped.interests.includes(interest), `${title} should include ${interest}`);
  }
});

test('per-store exclusions drop straps and size-dependent apparel, and Ant Esports no longer tags everything as Gaming', () => {
  const base = {
    handle: 'sample',
    variants: [{ price: '999.00', available: true }],
    images: [{ src: 'https://cdn.shopify.com/s/files/sample.jpg' }],
  };
  const noise = SHOPIFY_STORES.find((s) => s.merchant === 'Noise');
  const boldfit = SHOPIFY_STORES.find((s) => s.merchant === 'Boldfit');
  const ant = SHOPIFY_STORES.find((s) => s.merchant === 'Ant Esports');

  assert.equal(
    mapShopifyProductToGift({ ...base, id: 1, title: 'Noise 18 MM Metal Strap for Diva Araya Smartwatch' }, noise),
    null
  );
  assert.ok(mapShopifyProductToGift({ ...base, id: 2, title: 'Noise ColorFit Pulse Air Smartwatch' }, noise));

  assert.equal(mapShopifyProductToGift({ ...base, id: 3, title: 'Womens Cropped Camisole - Black' }, boldfit), null);
  assert.equal(mapShopifyProductToGift({ ...base, id: 4, title: 'Whey Protein Powder 1kg' }, boldfit), null);
  assert.ok(mapShopifyProductToGift({ ...base, id: 5, title: 'Cyclone Shaker 500ml - Orange' }, boldfit));

  assert.equal(mapShopifyProductToGift({ ...base, id: 6, title: 'Flora Love Personal Weighing Scale' }, ant), null);
  const mouse = mapShopifyProductToGift({ ...base, id: 7, title: 'GM60 RGB Gaming Mouse - Black' }, ant);
  assert.ok(mouse && mouse.interests.includes('Gaming'));
});

test('Shopify tags reflect product metadata rather than store-wide recipient, occasion, or personality defaults', () => {
  const base = {
    handle: 'sample-item',
    variants: [{ price: '1499.00', available: true }],
    images: [{ src: 'https://cdn.shopify.com/s/files/sample.jpg' }],
  };
  const giva = SHOPIFY_STORES.find((s) => s.merchant === 'GIVA');
  const boat = SHOPIFY_STORES.find((s) => s.merchant === 'boAt');
  const snitch = SHOPIFY_STORES.find((s) => s.merchant === 'Snitch');

  const necklace = mapShopifyProductToGift(
    { ...base, id: 101, handle: 'rose-gold-heart-necklace', title: 'Rose Gold Deer Heart Necklace', product_type: 'Necklace', tags: ['Silver', 'Gift'] },
    giva
  );
  assert.ok(necklace);
  assert.deepEqual(necklace.genderTags, ['female']);
  assert.equal(necklace.relationshipTags.includes('Boyfriend'), false);
  assert.deepEqual(necklace.occasionTags, []);
  assert.equal(necklace.personalityTags.includes('Romantic'), false);
  assert.ok(necklace.giftingIntentTags.includes('romantic'));
  assert.ok(necklace.giftingIntentTags.includes('meaningful jewellery'));

  const anklets = mapShopifyProductToGift(
    { ...base, id: 102, handle: 'silver-anklets', title: 'Sterling Silver Charm Anklets', product_type: 'Anklet', tags: ['Silver'] },
    giva
  );
  assert.ok(anklets);
  assert.deepEqual(anklets.genderTags, ['female']);
  assert.equal(anklets.relationshipTags.includes('Boyfriend'), false);
  assert.deepEqual(anklets.occasionTags, []);

  const mensBracelet = mapShopifyProductToGift(
    { ...base, id: 103, handle: 'ixia-mens-bracelet', title: 'IXIA by GIVA Pitch Black Bracelet For Men', product_type: 'Bracelet', tags: ['Men'] },
    giva
  );
  assert.ok(mensBracelet);
  assert.deepEqual(mensBracelet.genderTags, ['male']);
  assert.equal(mensBracelet.relationshipTags.includes('Boyfriend'), false);
  assert.equal(mensBracelet.giftingIntentTags.includes('romantic'), false);
  assert.equal(mensBracelet.giftingIntentTags.includes('meaningful jewellery'), false);

  const personalizedBracelet = mapShopifyProductToGift(
    { ...base, id: 107, handle: 'engraved-mens-bracelet', title: 'Personalized Engraved Bracelet For Men', product_type: 'Bracelet', tags: ['Men'] },
    giva
  );
  assert.ok(personalizedBracelet);
  assert.ok(personalizedBracelet.giftingIntentTags.includes('personalized'));
  assert.ok(personalizedBracelet.giftingIntentTags.includes('meaningful jewellery'));

  const powerBank = mapShopifyProductToGift(
    { ...base, id: 104, handle: 'energyshroom-power-bank', title: 'boAt Energyshroom 10000mAh Power Bank', product_type: 'Power Bank' },
    boat
  );
  assert.ok(powerBank);
  assert.equal(powerBank.relationshipTags.includes('Boyfriend'), false);
  assert.equal(powerBank.personalityTags.includes('Romantic'), false);
  assert.equal(powerBank.giftingIntentTags.includes('romantic'), false);

  const perfume = mapShopifyProductToGift(
    { ...base, id: 105, handle: 'noir-edp-perfume', title: 'Snitch Noir Eau De Parfum Perfume', product_type: 'Fragrance' },
    snitch
  );
  assert.ok(perfume);
  assert.equal(perfume.relationshipTags.includes('Boyfriend'), false);
  assert.equal(perfume.personalityTags.includes('Romantic'), false);
  assert.equal(perfume.giftingIntentTags.includes('romantic'), false);

  const chumbak = SHOPIFY_STORES.find((s) => s.merchant === 'Chumbak');
  const genericMug = mapShopifyProductToGift(
    { ...base, id: 106, handle: 'ceramic-mug', title: 'Ceramic Coffee Mug', product_type: 'Drinkware', tags: ['Ceramic'] },
    chumbak
  );
  assert.ok(genericMug);
  assert.deepEqual(genericMug.relationshipTags, []);
  assert.deepEqual(genericMug.personalityTags, []);
  assert.deepEqual(genericMug.occasionTags, []);

  assert.equal(
    mapShopifyProductToGift(
      {
        ...base,
        id: 108,
        handle: 'unclassified-item',
        title: 'Unclassified Product',
        product_type: 'Miscellaneous',
        tags: [],
        body_html: '<p>A product without a gift category.</p>',
      },
      giva
    ),
    null
  );
});