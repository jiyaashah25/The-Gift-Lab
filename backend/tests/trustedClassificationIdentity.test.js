import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import {
  TRUSTED_GIFT_CLASSIFICATIONS,
  canonicalProductUrlKey,
  classificationForProduct,
  getTrustedGiftClassification,
  isTrustedIntimate,
  isTrustedRomantic,
} from '../src/services/products/trustedGiftClassifications.js';
import { normalizeProduct } from '../src/services/products/productNormalizer.js';
import { validateCatalogueProducts } from '../src/services/products/catalogueValidator.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const VALENTINES = "Valentine's Day";
const RING_ID = 'shopify-giva-8844405670050';
const SILVER_ID = 'curated-giva-silver-cupid-arrow-couple-bands';

const reviewedRing = () => CURATED_CATALOGUE.find((p) => p.id === RING_ID);
const reviewedSilver = () => CURATED_CATALOGUE.find((p) => p.id === SILVER_ID);

// A live-feed-style Shopify product for the same GIVA item, built the way the adapter builds it.
function liveGivaRing(overrides = {}) {
  return {
    id: RING_ID,
    title: 'Dual Tone Heart Silver Couple Ring',
    description: 'Live feed copy',
    category: 'Jewellery & Accessories',
    interests: ['Jewellery'],
    personalityTags: [],
    occasionTags: [],
    relationshipTags: ['Partner'],
    giftingIntentTags: [],
    price: 6999,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    imageUrl: 'https://cdn.shopify.com/s/files/1/0061/8378/0442/files/ring.jpg',
    productUrl: 'https://www.giva.co/products/dual-tone-heart-silver-couple-ring',
    merchant: 'GIVA',
    source: 'shopify-storefront-api',
    ...overrides,
  };
}

const basePrefs = {
  ageGroup: 'adults',
  gender: 'Other',
  interests: ['Jewellery'],
  personality: ['Romantic'],
  relationship: 'Partner',
  occasion: VALENTINES,
  minBudget: 500,
  maxBudget: 10000,
};

const eligible = (p, overrides = {}) =>
  scoreAndRankProducts([p], { ...basePrefs, ...overrides }).length > 0;

// ---------- identity: the reviewed product itself ----------

test('the reviewed GIVA ring is trusted when its identity matches exactly', () => {
  assert.equal(isTrustedRomantic(reviewedRing()), true);
  assert.ok(getTrustedGiftClassification(reviewedRing()));
});

test('a live GIVA feed copy of the same product with the same ID, merchant and URL is trusted', () => {
  assert.equal(isTrustedRomantic(liveGivaRing()), true);
});

test('the reviewed Silver Cupid Arrow couple rings are trusted', () => {
  assert.equal(isTrustedRomantic(reviewedSilver()), true);
  assert.equal(isTrustedIntimate(reviewedSilver()), false);
});

test('the reviewed personalised couple photo album is trusted only for its exact merchant and URL', () => {
  const album = CURATED_CATALOGUE.find(
    (p) => p.id === 'curated-june-shop-couples-anniversary-photo-book'
  );
  assert.ok(album);
  assert.equal(isTrustedRomantic(album), true);
  assert.equal(isTrustedIntimate(album), false);
  assert.equal(isTrustedRomantic({ ...album, merchant: 'GIVA' }), false);
  assert.equal(
    isTrustedRomantic({ ...album, productUrl: 'https://thejuneshop.com/products/other-album' }),
    false
  );
});

// ---------- ID collisions from untrusted products ----------

test('a product reusing the ring ID from a different merchant does not inherit the classification', () => {
  const impostor = liveGivaRing({ merchant: 'Amazon', productUrl: 'https://www.amazon.in/dp/B000GAYQJ0' });
  assert.equal(isTrustedRomantic(impostor), false);
  assert.equal(eligible(impostor, { relationship: 'Partner', interests: ['Unrelated Interest'] }), false);
});

test('a product reusing the ring ID with the same merchant but a different product URL does not inherit it', () => {
  const impostor = liveGivaRing({ productUrl: 'https://www.giva.co/products/some-other-ring' });
  assert.equal(isTrustedRomantic(impostor), false);
  assert.equal(eligible(impostor, { relationship: 'Partner', interests: ['Unrelated Interest'] }), false);
});

test('a product reusing the ring ID from an unreviewed source does not inherit the classification', () => {
  const unreviewed = liveGivaRing({ source: 'gemini-generated' });
  assert.equal(isTrustedRomantic(unreviewed), false);
  assert.equal(eligible(unreviewed, { relationship: 'Partner', interests: ['Unrelated Interest'] }), false);
});

test('a product reusing the Silver Cupid Arrow ID from another merchant is not romantic', () => {
  const impostor = {
    ...reviewedSilver(),
    merchant: 'Flipkart',
    productUrl: 'https://www.flipkart.com/silver-cupid-arrow-couple-bands/p/itm000',
  };
  assert.equal(isTrustedRomantic(impostor), false);
  // Policy: an ordinary product may appear in romantic mode only through a selected interest match,
  // never through the romantic gate. So it must be admitted as a Jewellery item, not as a romantic pick.
  const admitted = scoreAndRankProducts([impostor], { ...basePrefs, relationship: 'Boyfriend', occasion: "Valentine's Day", interests: ['Jewellery'] });
  assert.ok(admitted.every((r) => r.matchedInterests.includes('Jewellery')));
  assert.ok(admitted.every((r) => !isTrustedRomantic(r)));
});

test('a live product with a different ID but the same merchant and URL is not classified by URL alone', () => {
  const renamed = liveGivaRing({ id: 'shopify-giva-999999' });
  assert.equal(isTrustedRomantic(renamed), false);
});

test('the product URL differs only by query string or trailing slash: the reviewed identity still matches', () => {
  const withQuery = liveGivaRing({ productUrl: 'https://www.giva.co/products/dual-tone-heart-silver-couple-ring/?variant=1' });
  assert.equal(isTrustedRomantic(withQuery), true);
  // Pathname case is part of product identity and must not be folded.
  assert.notEqual(
    canonicalProductUrlKey('https://www.giva.co/products/Dual-Tone-Heart-Silver-Couple-Ring/'),
    canonicalProductUrlKey('https://www.giva.co/products/dual-tone-heart-silver-couple-ring')
  );
});

test('a product carrying its own romantic or intimate flags cannot classify itself', () => {
  const selfClaimed = liveGivaRing({ id: 'self-claimed-test', isRomantic: true, isIntimate: true, productUrl: 'https://www.giva.co/products/self-claimed' });
  assert.equal(isTrustedRomantic(selfClaimed), false);
  assert.equal(isTrustedIntimate(selfClaimed), false);
});

test('Gemini intelligence naming romantic or couple terms never classifies a product', () => {
  const plain = liveGivaRing({ id: 'plain-gemini-test', productUrl: 'https://www.giva.co/products/plain-gemini-test', merchant: 'GIVA' });
  const intelligence = {
    keywords: ['romantic', 'couple', 'valentine'],
    productTypes: ['Couple Ring', 'Romantic Jewellery'],
    keywordsByInterest: { Jewellery: ['romantic couple ring'] },
    categories: ['Romantic Gifts'],
  };
  const results = scoreAndRankProducts([plain], { ...basePrefs, interests: ['Unrelated Interest'] }, intelligence);
  assert.equal(isTrustedRomantic(plain), false);
  assert.equal(results.length, 0, 'an unclassified product must not pass the Valentine\'s gate on AI terms');
});

test('derived romantic intent tags never classify a product', () => {
  const derived = liveGivaRing({
    id: 'derived-intent-test',
    productUrl: 'https://www.giva.co/products/derived-intent-test',
    giftingIntentTags: ['romantic', 'couple gifts', 'meaningful jewellery'],
    personalityTags: ['Romantic'],
  });
  assert.equal(isTrustedRomantic(derived), false);
  assert.equal(eligible(derived, { relationship: 'Partner', interests: ['Unrelated Interest'] }), false);
});

// ---------- helper and identity construction ----------

test('classificationForProduct records identity from the product, not from caller input', () => {
  const product = liveGivaRing({ id: 'identity-helper-test', productUrl: 'https://www.giva.co/products/identity-helper-test', merchant: 'GIVA' });
  const entry = classificationForProduct(product, { isRomantic: true, expectedSources: ['shopify-storefront-api'], basis: 'test', reviewedAt: '2026-12-09' });
  assert.equal(entry.id, 'identity-helper-test');
  assert.equal(entry.merchant, 'GIVA');
  assert.equal(entry.canonicalUrlKey, 'https://www.giva.co/products/identity-helper-test');
  assert.equal(entry.isIntimate, false);
});

test('a registered classification is honoured only for the matching identity', () => {
  const fixture = {
    id: 'registered-identity-test',
    title: 'Registered couple keepsake',
    description: 'Synthetic',
    category: 'Gifts',
    interests: ['Photography'],
    personalityTags: ['Creative'],
    occasionTags: [VALENTINES],
    relationshipTags: ['Boyfriend'],
    giftingIntentTags: [],
    price: 1500,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    imageUrl: '/assets/gifts/placeholder.svg',
    productUrl: 'https://www.amazon.in/dp/B0REGISTER1',
    merchant: 'Amazon',
  };
  TRUSTED_GIFT_CLASSIFICATIONS.set(fixture.id, classificationForProduct(fixture, { isRomantic: true, expectedSources: ['curated-catalogue'], basis: 'test', reviewedAt: '2026-12-09' }));
  try {
    assert.equal(isTrustedRomantic(fixture), true);
    assert.equal(isTrustedRomantic({ ...fixture, merchant: 'Flipkart' }), false);
    assert.equal(isTrustedRomantic({ ...fixture, productUrl: 'https://www.amazon.in/dp/B0OTHER001' }), false);
    assert.equal(isTrustedRomantic({ ...fixture, source: 'gemini' }), false);
  } finally {
    TRUSTED_GIFT_CLASSIFICATIONS.delete(fixture.id);
  }
});

// ---------- the new verified couple ring ----------

test('Silver Cupid Arrow couple rings are eligible for Boyfriend on Valentine\'s Day with Jewellery selected', () => {
  assert.equal(eligible(reviewedSilver(), { relationship: 'Boyfriend', interests: ['Jewellery'] }), true);
  assert.equal(eligible(reviewedSilver(), { relationship: 'Wife', interests: ['Jewellery'] }), true);
});

test('Silver Cupid Arrow couple rings are excluded for Valentine\'s Day for an explicitly unrelated recipient', () => {
  assert.equal(eligible(reviewedSilver(), { relationship: 'Mother', interests: ['Jewellery'] }), false);
});

test('Silver Cupid Arrow couple rings follow ordinary birthday behaviour (no romantic gate)', () => {
  assert.equal(eligible(reviewedSilver(), { relationship: 'Partner', occasion: 'Birthday' }), true);
});

test('Silver Cupid Arrow record passes the catalogue validator and carries verified price metadata', () => {
  const result = validateCatalogueProducts([reviewedSilver()]);
  assert.deepEqual(result.errors, []);
  assert.equal(reviewedSilver().priceStatus, 'verified');
  assert.equal(reviewedSilver().price, 4499);
  assert.equal(reviewedSilver().lastVerifiedAt, '2026-12-10');
});

test('Silver Cupid Arrow record normalises with its verified URL, image and identity fields intact', () => {
  const normalized = normalizeProduct(reviewedSilver());
  assert.equal(normalized.productUrl, 'https://www.giva.co/products/silver-cupid-arrow-couple-bands');
  assert.equal(normalized.imageUrl, 'https://cdn.shopify.com/s/files/1/0061/8378/0442/files/R078_2_7090be3b-abb6-4c32-8e60-2184239d026c.jpg?v=1786449432&width=3840');
  assert.equal(normalized.merchant, 'GIVA');
  assert.equal(normalized.source, 'curated-catalogue');
  assert.equal(isTrustedRomantic(normalized), true, 'normalised product must keep its trusted identity');
});

test('Only reviewed products carry romantic classification in the trusted map', () => {
  const ids = [...TRUSTED_GIFT_CLASSIFICATIONS.keys()].sort();
  assert.deepEqual(ids, [
    RING_ID,
    SILVER_ID,
    'curated-june-shop-couples-anniversary-photo-book',
    'curated-durex-turn-on-couples-card-game',
    'curated-durex-lights-off-eye-mask',
    'curated-durex-positions-of-play-card-game',
  ].sort());
});

// ---------- per-product source identity ----------

test('the reviewed ring is trusted only from its own storefront source', () => {
  assert.equal(isTrustedRomantic(liveGivaRing({ source: 'shopify-storefront-api' })), true);
  assert.equal(isTrustedRomantic(liveGivaRing({ source: 'curated-catalogue' })), false, 'ring is not expected from the curated source');
  assert.equal(isTrustedRomantic(liveGivaRing({ source: 'firestore-curated' })), false, 'ring is not expected from Firestore');
});

test('the Silver Cupid Arrow rings are trusted from curated and Firestore sources, not from the storefront feed', () => {
  assert.equal(isTrustedRomantic({ ...reviewedSilver(), source: 'curated-catalogue' }), true);
  assert.equal(isTrustedRomantic({ ...reviewedSilver(), source: 'firestore-curated' }), true);
  assert.equal(isTrustedRomantic({ ...reviewedSilver(), source: 'shopify-storefront-api' }), false);
});

test('every trusted entry lists explicit, reviewed sources and no entry lists all of them by default', () => {
  const allSources = ['curated-catalogue', 'firestore-curated', 'shopify-storefront-api'];
  for (const [id, entry] of TRUSTED_GIFT_CLASSIFICATIONS) {
    assert.ok(Array.isArray(entry.expectedSources) && entry.expectedSources.length > 0, id);
    assert.ok(entry.expectedSources.every((source) => allSources.includes(source)), id);
  }
  assert.deepEqual(
    [...TRUSTED_GIFT_CLASSIFICATIONS.get('shopify-giva-8844405670050').expectedSources],
    ['shopify-storefront-api']
  );
});

test('classificationForProduct rejects a missing, empty or unrecognised expectedSources list', () => {
  const product = liveGivaRing({ id: 'sources-required-test', productUrl: 'https://www.giva.co/products/sources-required-test' });
  assert.throws(() => classificationForProduct(product, { isRomantic: true }), /expectedSources/);
  assert.throws(() => classificationForProduct(product, { isRomantic: true, expectedSources: [] }), /expectedSources/);
  assert.throws(() => classificationForProduct(product, { isRomantic: true, expectedSources: ['gemini'] }), /Unrecognised source/);
});

// ---------- HTTPS-only URL identity ----------

test('a plain-HTTP copy of the reviewed ring URL does not match', () => {
  const insecure = liveGivaRing({ productUrl: 'http://www.giva.co/products/dual-tone-heart-silver-couple-ring' });
  assert.equal(isTrustedRomantic(insecure), false);
  assert.equal(canonicalProductUrlKey('http://www.giva.co/products/dual-tone-heart-silver-couple-ring'), null);
});

test('invalid, empty and non-web product URLs never match', () => {
  for (const productUrl of ['', '   ', 'not a url', 'ftp://www.giva.co/products/dual-tone-heart-silver-couple-ring', 'javascript:alert(1)', undefined]) {
    assert.equal(isTrustedRomantic(liveGivaRing({ productUrl })), false, String(productUrl));
  }
});

test('a classification cannot be created for a non-HTTPS product URL', () => {
  const product = liveGivaRing({ id: 'insecure-create-test', productUrl: 'http://www.giva.co/products/insecure-create-test' });
  assert.throws(() => classificationForProduct(product, { isRomantic: true, expectedSources: ['curated-catalogue'] }), /HTTPS/);
});

test('harmless query-string, fragment and trailing-slash variants of the reviewed HTTPS URL still match', () => {
  assert.equal(isTrustedRomantic(liveGivaRing({ productUrl: 'https://www.giva.co/products/dual-tone-heart-silver-couple-ring/' })), true);
  assert.equal(isTrustedRomantic(liveGivaRing({ productUrl: 'https://www.giva.co/products/dual-tone-heart-silver-couple-ring?variant=2#reviews' })), true);
  assert.equal(
    canonicalProductUrlKey('https://WWW.GIVA.CO/products/dual-tone-heart-silver-couple-ring/?x=1'),
    'https://www.giva.co/products/dual-tone-heart-silver-couple-ring'
  );
});

test('an HTTPS URL on a different host with the same path does not match', () => {
  assert.equal(isTrustedRomantic(liveGivaRing({ productUrl: 'https://www.example.in/products/dual-tone-heart-silver-couple-ring' })), false);
});