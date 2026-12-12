import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOPIFY_STORES, mapShopifyProductToGift } from '../src/services/products/shopifyStorefrontAdapter.js';
import { inferMerchantFromUrl, isValidMerchantUrl, SUPPORTED_MERCHANTS } from '../src/services/products/productNormalizer.js';

const STORE = SHOPIFY_STORES.find((s) => s.merchant === 'Genius Box');

// Real product records copied from https://www.geniusbox.in/products.json (trimmed to the fields the mapper reads).
function feedProduct(overrides = {}) {
    return {
        id: 1927932608578,
        title: 'FARM FUN | EDUCATIONAL ACTIVITY KIT | CREATIVE ACTIVTIES, PUZZLES, GAMES AND FUN LEARNING PROJECTS | AGE: 3+ YEARS',
        handle: 'farm-fun',
        body_html: '<div><p>The Genius Box "Farm Fun" kit is packed with 7 engaging activities to inspire and educate children.</p></div>',
        vendor: 'geniusbox.in',
        product_type: '',
        tags: ['AGES 3+', 'Animals & Wildlife', 'Educational', 'Imaginative Play'],
        variants: [
            {
                id: 15912441479234,
                price: '1499.00',
                compare_at_price: '2000.00',
                available: true,
                sku: 'PLAK0010',
            },
        ],
        images: [
            { src: 'https://cdn.shopify.com/s/files/1/0101/0650/3234/products/FARMFUN1.jpg?v=1620566675', width: 846, height: 846 },
        ],
        ...overrides,
    };
}

const LEARNING_TABLE = feedProduct({
    id: 8673894236322,
    title: 'Genius Box STEM Lab Learning Table for Schools Educational Lab Bench with Storage for Experiments, Learning & Creativity',
    handle: 'genius-box-stem-lab-learning-play-table-for-school-educational-play-lab-bench-with-storage-for-experiments-learning-creativity',
    tags: [],
    variants: [{ id: 45514245669026, price: '49999.00', compare_at_price: '49999.00', available: true, sku: null }],
    images: [{ src: 'https://cdn.shopify.com/s/files/1/0101/0650/3234/files/STEAM-1.jpg?v=1773742416', width: 1800, height: 1800 }],
});

test('Genius Box is registered as a Shopify storefront with the shared feed path', () => {
    assert.ok(STORE, 'a Genius Box store entry must exist');
    assert.equal(STORE.baseUrl, 'https://www.geniusbox.in');
    // limit=100 means the store's 34 products arrive in one request.
    assert.equal(STORE.feedPath, '/products.json?limit=100');
});

test('Genius Box domains are recognised as an allowed merchant', () => {
    assert.equal(inferMerchantFromUrl('https://www.geniusbox.in/products/farm-fun'), 'Genius Box');
    assert.equal(inferMerchantFromUrl('https://geniusbox.in/products/farm-fun'), 'Genius Box');
    assert.equal(isValidMerchantUrl('https://www.geniusbox.in/products/farm-fun'), true);
    assert.ok(SUPPORTED_MERCHANTS.includes('Genius Box'));
});

test('a plain http or unrelated Genius Box lookalike is not a valid merchant URL', () => {
    assert.equal(isValidMerchantUrl('http://www.geniusbox.in/products/farm-fun'), false);
    assert.equal(isValidMerchantUrl('https://geniusbox.in.example.com/products/farm-fun'), false);
});

test('a Genius Box kit maps to a verified rupee product with its own store URL and image', () => {
    const gift = mapShopifyProductToGift(feedProduct(), STORE, '2026-12-12');
    assert.ok(gift, 'Farm Fun should be accepted');
    assert.equal(gift.merchant, 'Genius Box');
    assert.equal(gift.price, 1499);
    assert.equal(gift.currency, 'INR');
    assert.equal(gift.productUrl, 'https://www.geniusbox.in/products/farm-fun');
    assert.match(gift.imageUrl, /^https:\/\/cdn\.shopify\.com\//);
});

test('the STEM Lab Learning Table is excluded and never reaches the catalogue', () => {
    assert.equal(mapShopifyProductToGift(LEARNING_TABLE, STORE, '2026-12-12'), null);
});

test('the exclusion does not remove ordinary kits that merely contain the word lab', () => {
    const kit = feedProduct({
        title: 'SCIENCE LAB | EDUCATIONAL ACTIVITY KIT | 30 SCIENCE EXPERIMENTS | AGE: 5+ YEARS',
        handle: 'science-lab',
    });
    const gift = mapShopifyProductToGift(kit, STORE, '2026-12-12');
    assert.ok(gift, 'Science Lab kit should remain available');
});

test('a Genius Box kit with no price or no image is rejected rather than shown', () => {
    assert.equal(
        mapShopifyProductToGift(feedProduct({ variants: [{ id: 1, price: '0.00', available: true }] }), STORE, '2026-12-12'),
        null
    );
    assert.equal(mapShopifyProductToGift(feedProduct({ images: [] }), STORE, '2026-12-12'), null);
});

test('a sold-out Genius Box kit is not offered', () => {
    const soldOut = feedProduct({
        variants: [{ id: 2, price: '1499.00', available: false }],
    });
    assert.equal(mapShopifyProductToGift(soldOut, STORE, '2026-12-12'), null);
});

test('projectile and chemical kits are held back until reviewed', () => {
    const held = [
        'BALLISTA LAUNCHER | DIY BUILDING KIT | EASY CONSTRUCTION | PLAYFULL LEARNING | AGE: 8+ YEARS',
        'TREBUCHET SHOOTER | DIY BUILDING KIT | EASY CONSTRUCTION | PLAYFULL LEARNING| AGE: 8+ YEARS',
        'SLINGSHOT CATAPULT | DIY BUILDING KIT | EASY CONSTRUCTION | PLAYFULL LEARNING| AGE: 8+ YEARS',
        'EXPLOSIVE SCIENCE | EDUCATIONAL ACTIVITY KIT | 3 S.T.E.M. PROJECTS INSIDE | AGE: 7+',
        'ELEPHANT TOOTHPASTE | SCIENCE ACITIVITY KIT | AGE: 5+ YEARS',
    ];
    for (const title of held) {
        const raw = feedProduct({ title, handle: title.toLowerCase().replace(/[^a-z0-9]+/g, '-') });
        assert.equal(mapShopifyProductToGift(raw, STORE, '2026-12-12'), null, `should be held back: ${title}`);
    }
});

test('educational kits are classified into the two quiz interests they fit', () => {
    const gift = mapShopifyProductToGift(feedProduct(), STORE, '2026-12-12');
    assert.deepEqual([...gift.interests].sort(), ['DIY and Crafts', 'Experiences and Activities'].sort());
    assert.equal(gift.category, 'Toys & Games');
});

test('the store rule never touches products from other merchants', () => {
    // A product with the same educational wording but from a different store must stay unclassified.
    const otherStore = { merchant: 'Some Other Store', baseUrl: 'https://www.example.com', feedPath: '/products.json' };
    assert.equal(mapShopifyProductToGift(feedProduct(), otherStore, '2026-12-12'), null);
});

test('a Genius Box item with no educational wording and no general keyword is not shown', () => {
    const plain = feedProduct({ title: 'Zephyr Widget Deluxe', handle: 'zephyr-widget-deluxe', tags: [], product_type: '' });
    assert.equal(mapShopifyProductToGift(plain, STORE, '2026-12-12'), null);
});