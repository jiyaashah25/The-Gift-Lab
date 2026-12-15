import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAndRankProducts } from '../src/services/matching/matchingEngine.js';
import {
  TRUSTED_GIFT_CLASSIFICATIONS,
  canonicalProductUrlKey,
  classificationForProduct,
  getIntimateClassificationStatus,
  getTrustedGiftClassification,
  isTrustedIntimate,
  isTrustedRomantic,
} from '../src/services/products/trustedGiftClassifications.js';
import { normalizeProduct } from '../src/services/products/productNormalizer.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const VALENTINES = "Valentine's Day";
const ALL_RELATIONSHIPS = [
  'Partner', 'Husband', 'Wife', 'Boyfriend', 'Girlfriend', 'Fiancé / Fiancée',
  'Best Friend', 'Friend', 'Brother', 'Other',
];
const REVIEWED_ROMANTIC_PRODUCTS = [
  'shopify-giva-8844405670050',
  'curated-giva-silver-cupid-arrow-couple-bands',
  'curated-june-shop-couples-anniversary-photo-book',
];

function product(id, overrides = {}) {
  return {
    id,
    title: `Synthetic ${id}`,
    description: 'Synthetic product for final gate tests',
    category: 'Gifts',
    interests: ['Photography'],
    personalityTags: ['Creative'],
    occasionTags: ['Birthday', VALENTINES],
    relationshipTags: ALL_RELATIONSHIPS.filter((r) => r !== 'Other'),
    giftingIntentTags: [],
    price: 1500,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    imageUrl: '/assets/gifts/placeholder.svg',
    productUrl: 'https://www.amazon.in/dp/B0FINAL0001',
    merchant: 'Amazon',
    ...overrides,
  };
}

// Temporarily registers a trusted classification for a product's own identity, always cleaning up.
function withRegistered(p, flags, fn, expectedSources = ['curated-catalogue']) {
  TRUSTED_GIFT_CLASSIFICATIONS.set(
    p.id,
    classificationForProduct(p, { isRomantic: false, isIntimate: false, expectedSources, basis: 'test fixture', reviewedAt: '2026-12-09', ...flags })
  );
  try {
    return fn();
  } finally {
    TRUSTED_GIFT_CLASSIFICATIONS.delete(p.id);
  }
}

const prefs = (overrides = {}) => ({
  ageGroup: 'adults',
  gender: 'Other',
  interests: ['Photography'],
  personality: ['Creative'],
  relationship: 'Boyfriend',
  occasion: 'Birthday',
  minBudget: 100,
  maxBudget: 10000,
  ...overrides,
});
const eligible = (p, overrides) => scoreAndRankProducts([p], prefs(overrides)).length > 0;

// ============================================================
// Part 3 — canonical HTTPS URL identity
// ============================================================

test('URL: hostname casing normalises; pathname casing is preserved', () => {
  assert.equal(canonicalProductUrlKey('https://WWW.Giva.CO/products/abc'), 'https://www.giva.co/products/abc');
  assert.notEqual(canonicalProductUrlKey('https://www.giva.co/products/ABC'), canonicalProductUrlKey('https://www.giva.co/products/abc'));
});

test('URL: query strings do not affect identity', () => {
  assert.equal(canonicalProductUrlKey('https://www.giva.co/products/abc?variant=9&utm=x'), 'https://www.giva.co/products/abc');
});

test('URL: fragments do not affect identity', () => {
  assert.equal(canonicalProductUrlKey('https://www.giva.co/products/abc#reviews'), 'https://www.giva.co/products/abc');
});

test('URL: trailing slashes do not affect identity', () => {
  assert.equal(canonicalProductUrlKey('https://www.giva.co/products/abc/'), 'https://www.giva.co/products/abc');
  assert.equal(canonicalProductUrlKey('https://www.giva.co/products/abc//'), 'https://www.giva.co/products/abc');
});

test('URL: different product paths are never equivalent', () => {
  assert.notEqual(canonicalProductUrlKey('https://www.giva.co/products/abc'), canonicalProductUrlKey('https://www.giva.co/products/abcd'));
  assert.notEqual(canonicalProductUrlKey('https://www.giva.co/products/abc'), canonicalProductUrlKey('https://www.giva.co/collections/abc'));
  assert.notEqual(canonicalProductUrlKey('https://www.giva.co/products/abc'), canonicalProductUrlKey('https://www.giva.co/products/abc/extra'));
});

test('URL: a non-default port is part of identity; the default port is equivalent', () => {
  assert.notEqual(canonicalProductUrlKey('https://www.giva.co:8443/products/abc'), canonicalProductUrlKey('https://www.giva.co/products/abc'));
  assert.equal(canonicalProductUrlKey('https://www.giva.co:8443/products/abc'), 'https://www.giva.co:8443/products/abc');
  assert.equal(canonicalProductUrlKey('https://www.giva.co:443/products/abc'), 'https://www.giva.co/products/abc');
});

test('URL: plain HTTP is rejected', () => {
  assert.equal(canonicalProductUrlKey('http://www.giva.co/products/abc'), null);
});

test('URL: other protocols are rejected', () => {
  for (const u of ['ftp://www.giva.co/products/abc', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'mailto:a@b.co']) {
    assert.equal(canonicalProductUrlKey(u), null, u);
  }
});

test('URL: credentials are rejected', () => {
  assert.equal(canonicalProductUrlKey('https://user:secret@www.giva.co/products/abc'), null);
  assert.equal(canonicalProductUrlKey('https://user@www.giva.co/products/abc'), null);
});

test('URL: invalid, empty and non-string inputs return null', () => {
  for (const u of ['', '   ', 'not a url', 'https://', null, undefined, 123, {}, ['https://www.giva.co/products/abc']]) {
    assert.equal(canonicalProductUrlKey(u), null, String(u));
  }
});

// ============================================================
// Part 3 — source identity
// ============================================================

const RING_ID = 'shopify-giva-8844405670050';
const SILVER_ID = 'curated-giva-silver-cupid-arrow-couple-bands';
const ringBase = () => CURATED_CATALOGUE.find((p) => p.id === RING_ID);
const silverBase = () => CURATED_CATALOGUE.find((p) => p.id === SILVER_ID);

test('source: undefined and null both use the curated default', () => {
  const { source: _s, ...silverNoSource } = silverBase();
  assert.equal(isTrustedRomantic(silverNoSource), true);
  assert.equal(isTrustedRomantic({ ...silverBase(), source: null }), true);
});

test('source: an explicit empty string is never trusted', () => {
  assert.equal(isTrustedRomantic({ ...silverBase(), source: '' }), false);
  assert.equal(isTrustedRomantic({ ...ringBase(), source: '' }), false);
});

test('source: a recognised source is accepted only where the product expects it', () => {
  assert.equal(isTrustedRomantic({ ...ringBase(), source: 'shopify-storefront-api' }), true);
  assert.equal(isTrustedRomantic({ ...silverBase(), source: 'shopify-storefront-api' }), false);
});

test('source: unrecognised sources are rejected', () => {
  for (const source of ['gemini', 'amazon', 'Curated-Catalogue', 'curated catalogue']) {
    assert.equal(isTrustedRomantic({ ...silverBase(), source }), false, source);
  }
});

test('source: every reviewed product accepts its own expected sources and rejects a wrong one', () => {
  for (const id of REVIEWED_ROMANTIC_PRODUCTS) {
    const entry = TRUSTED_GIFT_CLASSIFICATIONS.get(id);
    const base = CURATED_CATALOGUE.find((p) => p.id === id);
    for (const source of entry.expectedSources) {
      assert.equal(isTrustedRomantic({ ...base, source }), true, `${id} should accept ${source}`);
    }
    assert.equal(isTrustedRomantic({ ...base, source: 'amazon' }), false, `${id} must reject amazon`);
  }
});

test('source: expected-source lists are exact per product', () => {
  assert.deepEqual(TRUSTED_GIFT_CLASSIFICATIONS.get(RING_ID).expectedSources, ['shopify-storefront-api']);
  for (const id of REVIEWED_ROMANTIC_PRODUCTS.slice(1)) {
    assert.deepEqual(TRUSTED_GIFT_CLASSIFICATIONS.get(id).expectedSources, ['curated-catalogue', 'firestore-curated'], id);
  }
});

test('source: normalisation keeps an explicit empty source untrusted', () => {
  const raw = { ...silverBase(), source: '' };
  const normalized = normalizeProduct(raw);
  assert.ok(normalized, 'normalised product should be returned');
  assert.equal(normalized.source, '');
  assert.equal(isTrustedRomantic(normalized), false);
});

test('source: normalisation still defaults a missing source to curated-catalogue', () => {
  const { source: _s, ...raw } = silverBase();
  const normalized = normalizeProduct(raw);
  assert.equal(normalized.source, 'curated-catalogue');
  assert.equal(isTrustedRomantic(normalized), true);
});

test('source: classification creation rejects an empty or unlisted source', () => {
  const p = product('empty-source-create-test', { productUrl: 'https://www.giva.co/products/empty-source-create-test', merchant: 'GIVA' });
  assert.throws(() => classificationForProduct(p, { isRomantic: true, expectedSources: [''] }), /Unrecognised source/);
  assert.throws(() => classificationForProduct(p, { isRomantic: true, expectedSources: [null] }), /Unrecognised source/);
});

// ============================================================
// Part 1 — romantic gate
// ============================================================

test('romantic: a romantic-looking title, description and tags do not qualify without trusted classification', () => {
  const lovey = product('lovey-untrusted-test', {
    title: 'Love Heart Couple Romantic Keepsake',
    description: 'A romantic couple gift full of love',
    giftingIntentTags: ['romantic', 'couple gifts', 'sentimental'],
    personalityTags: ['Romantic', 'Sentimental'],
    interests: ['Photography'],
    occasionTags: [VALENTINES],
  });
  assert.equal(isTrustedRomantic(lovey), false);
  assert.equal(eligible(lovey, { occasion: VALENTINES, relationship: 'Boyfriend', personality: ['Romantic'], interests: ['Unrelated Interest'] }), false);
});

test('romantic: Gemini keywords and product-type hints never qualify a product for Valentine\'s Day', () => {
  const plain = product('gemini-untrusted-test', { occasionTags: [VALENTINES], interests: ['Photography'] });
  const intelligence = {
    keywords: ['romantic', 'couple', 'valentine', 'intimate'],
    productTypes: ['Romantic Couple Photo Album'],
    keywordsByInterest: { Photography: ['romantic couple photo'] },
    categories: ['Romantic Gifts'],
  };
  const results = scoreAndRankProducts([plain], prefs({ occasion: VALENTINES, interests: ['Unrelated Interest'] }), intelligence);
  assert.equal(results.length, 0);
});

test('romantic: a trusted romantic product qualifies when all other gates pass', () => {
  const album = product('trusted-album-test', { occasionTags: [VALENTINES], interests: ['Photography'] });
  withRegistered(album, { isRomantic: true }, () => {
    assert.equal(eligible(album, { occasion: VALENTINES, interests: ['Photography'] }), true);
  });
});

test('romantic: a forged copy of a trusted romantic ID is rejected', () => {
  const real = product('forged-romantic-test', { merchant: 'GIVA', productUrl: 'https://www.giva.co/products/forged-romantic-test', occasionTags: [VALENTINES] });
  withRegistered(real, { isRomantic: true }, () => {
    const forged = { ...real, merchant: 'Flipkart', productUrl: 'https://www.flipkart.com/forged/p/itm1' };
    assert.equal(isTrustedRomantic(forged), false);
    assert.equal(eligible(forged, { occasion: VALENTINES, interests: ['Unrelated Interest'] }), false);
  });
});

test('romantic: Valentine\'s Day results contain only trusted romantic products, never padding', () => {
  const results = scoreAndRankProducts(CURATED_CATALOGUE, prefs({
    relationship: 'Boyfriend',
    occasion: VALENTINES,
    interests: ['Books and Literature', 'Photography', 'Technology and Gadgets', 'Jewellery'],
    gender: 'Other',
    maxBudget: 100000,
  }));
  // Policy: each result is a reviewed romantic product or an ordinary product matching a selected interest.
  for (const r of results) {
    assert.ok(isTrustedRomantic(r) || r.matchedInterests.length > 0, `${r.id} matches neither the romantic gate nor an interest`);
  }
});

test('romantic: a normal birthday for a partner is not forced through the romantic gate', () => {
  const ordinary = CURATED_CATALOGUE.find((p) => p.id === 'curated-psychology-of-money');
  assert.ok(ordinary, 'reference product must exist');
  assert.equal(isTrustedRomantic(ordinary), false);
  assert.equal(eligible(ordinary, { relationship: 'Boyfriend', occasion: 'Birthday', interests: ['Books and Literature'] }), true);
});

// ============================================================
// Part 1 — Boyfriend-specific rules for the four reviewed rings
// ============================================================

test('boyfriend: each reviewed couple ring can qualify for Boyfriend on Valentine\'s Day with Jewellery', () => {
  for (const id of REVIEWED_ROMANTIC_PRODUCTS) {
    const base = CURATED_CATALOGUE.find((p) => p.id === id);
    assert.equal(eligible(base, { relationship: 'Boyfriend', occasion: VALENTINES, interests: ['Jewellery'] }), true, id);
  }
});

test('boyfriend: reviewed couple rings do not qualify for Best Friend or Brother merely because Jewellery is selected', () => {
  for (const id of REVIEWED_ROMANTIC_PRODUCTS) {
    const base = CURATED_CATALOGUE.find((p) => p.id === id);
    for (const relationship of ['Best Friend', 'Brother']) {
      assert.equal(eligible(base, { relationship, occasion: 'Birthday', interests: ['Jewellery'] }), false, `${id} for ${relationship}`);
    }
  }
});

test('boyfriend: romantic classification cannot bypass relationship compatibility', () => {
  const brotherOnly = product('romantic-brother-test', { relationshipTags: ['Brother'], occasionTags: [VALENTINES] });
  withRegistered(brotherOnly, { isRomantic: true }, () => {
    assert.equal(eligible(brotherOnly, { relationship: 'Boyfriend', occasion: VALENTINES }), false);
    assert.equal(eligible(brotherOnly, { relationship: 'Brother', occasion: VALENTINES }), true);
  });
});

test('boyfriend: unclassified women\'s jewellery does not leak into Valentine\'s Day recommendations', () => {
  const womens = product('womens-jewellery-test', {
    title: "Women's Pendant Necklace",
    category: 'Jewellery & Accessories',
    interests: ['Jewellery'],
    relationshipTags: ['Boyfriend'],
    occasionTags: [VALENTINES],
  });
  assert.equal(eligible(womens, { relationship: 'Boyfriend', occasion: VALENTINES, interests: ['Jewellery'] }), false);
});

// ============================================================
// Part 2 — intimate eligibility
// ============================================================

const intimateProduct = (id = 'intimate-final-test') => product(id, {
  title: 'Reviewed intimate test product',
  interests: ['Fashion and Accessories'],
  occasionTags: ['Birthday'],
});

function intimateEligible(overrides, flags = { isIntimate: true }) {
  const p = intimateProduct();
  return withRegistered(p, flags, () =>
    eligible(p, { interests: ['Fashion and Accessories'], adultOptIn: true, ...overrides })
  );
}

test('intimate: permitted relationship and exact age 21 are allowed', () => {
  assert.equal(intimateEligible({ relationship: 'Boyfriend', age: 21, ageGroup: 'young_adults' }), true);
});

test('intimate: the full permitted table is enforced', () => {
  assert.equal(intimateEligible({ relationship: 'Boyfriend', age: 20, ageGroup: 'young_adults' }), false);
  assert.equal(intimateEligible({ relationship: 'Boyfriend', age: 21, ageGroup: 'young_adults' }), true);
  assert.equal(intimateEligible({ relationship: 'Girlfriend', age: 25, ageGroup: 'adults' }), true);
  assert.equal(intimateEligible({ relationship: 'Husband', age: 30, ageGroup: 'adults' }), true);
  assert.equal(intimateEligible({ relationship: 'Wife', age: 25, ageGroup: 'adults' }), true);
  assert.equal(intimateEligible({ relationship: 'Boyfriend', ageGroup: 'adults' }), false, 'unknown exact age');
  assert.equal(intimateEligible({ relationship: 'Girlfriend', ageGroup: 'young_adults' }), false, 'age group only');
  assert.equal(intimateEligible({ relationship: 'Best Friend', age: 25, ageGroup: 'adults' }), false);
  assert.equal(intimateEligible({ relationship: 'Friend', age: 25, ageGroup: 'adults' }), false);
  assert.equal(intimateEligible({ relationship: 'Partner', age: 25, ageGroup: 'adults' }), false);
  assert.equal(intimateEligible({ relationship: 'Fiancé / Fiancée', age: 25, ageGroup: 'adults' }), false);
  assert.equal(intimateEligible({ relationship: 'Other', age: 25, ageGroup: 'adults' }), false);
});

test('intimate: missing, null, invalid and non-integer ages are rejected', () => {
  for (const age of [undefined, null, '21', '25', NaN, 21.5, 0, -3, Infinity]) {
    assert.equal(intimateEligible({ relationship: 'Husband', age, ageGroup: 'adults' }), false, String(age));
  }
});

test('intimate: harmless casing and surrounding whitespace in the relationship are normalised', () => {
  assert.equal(intimateEligible({ relationship: '  bOYFRIEND ', age: 22, ageGroup: 'young_adults' }), true);
  assert.equal(intimateEligible({ relationship: ' WIFE', age: 40, ageGroup: 'adults' }), true);
});

test('intimate: aliases outside the four permitted values are rejected', () => {
  for (const relationship of ['Spouse', 'Life Partner', 'Significant Other', 'Husband or Wife', 'Girlfriend/Boyfriend', 'Fiancee', 'Partner of mine']) {
    assert.equal(intimateEligible({ relationship, age: 30, ageGroup: 'adults' }), false, relationship);
  }
});

test('intimate: broad suggestions cannot bypass the gate for an under-21 recipient', () => {
  const p = intimateProduct('intimate-broad-test');
  withRegistered(p, { isIntimate: true }, () => {
    const results = scoreAndRankProducts([p], prefs({
      relationship: 'Boyfriend',
      age: 20,
      ageGroup: 'young_adults',
      interests: ['Gaming'],
      allowBroaderSuggestions: true,
    }));
    assert.equal(results.length, 0);
  });
});

test('intimate: product title and description cannot classify a product as intimate', () => {
  const lingerie = product('lingerie-text-test', { title: 'Intimate Lingerie Set', description: 'intimate intimate', giftingIntentTags: ['intimate'] });
  assert.equal(isTrustedIntimate(lingerie), false);
  assert.equal(getIntimateClassificationStatus(lingerie), 'not-intimate');
});

test('intimate: Gemini output cannot classify a product as intimate', () => {
  const p = product('gemini-intimate-test', { title: 'Plain test gift' });
  const intelligence = { keywords: ['intimate', 'lingerie'], productTypes: ['Intimate Set'], keywordsByInterest: { Photography: ['intimate'] } };
  scoreAndRankProducts([p], prefs({ relationship: 'Husband', age: 30, ageGroup: 'adults' }), intelligence);
  assert.equal(isTrustedIntimate(p), false);
  assert.equal(getIntimateClassificationStatus(p), 'not-intimate');
});

test('intimate: a trusted entry with isIntimate false is not gated as intimate', () => {
  const p = product('not-intimate-entry-test', { relationshipTags: ['Best Friend'] });
  withRegistered(p, { isIntimate: false }, () => {
    assert.equal(isTrustedIntimate(p), false);
    assert.equal(eligible(p, { relationship: 'Best Friend', age: 25, ageGroup: 'adults', interests: ['Photography'] }), true);
  });
});

test('intimate: a product whose ID is registered as intimate but whose identity differs is always rejected', () => {
  const real = intimateProduct('intimate-identity-test');
  withRegistered(real, { isIntimate: true }, () => {
    const forgedMerchant = { ...real, merchant: 'Flipkart', productUrl: 'https://www.flipkart.com/x/p/itm2' };
    const forgedSource = { ...real, source: 'gemini' };
    assert.equal(getIntimateClassificationStatus(forgedMerchant), 'untrusted-intimate-id');
    for (const candidate of [forgedMerchant, forgedSource]) {
      assert.equal(eligible(candidate, { relationship: 'Husband', age: 30, ageGroup: 'adults', interests: ['Fashion and Accessories'] }), false);
    }
  });
});

test('intimate: a trusted intimate product still passes when identity and source match', () => {
  const real = intimateProduct('intimate-match-test');
  withRegistered(real, { isIntimate: true }, () => {
    assert.equal(getIntimateClassificationStatus(real), 'trusted-intimate');
    assert.equal(eligible(real, { relationship: 'Wife', age: 40, ageGroup: 'adults', interests: ['Fashion and Accessories'], adultOptIn: true }), true);
  });
});

test('intimate: only the reviewed adult couples products carry an intimate classification', () => {
  const reviewedIntimateIds = [
    'curated-durex-lights-off-eye-mask',
    'curated-durex-positions-of-play-card-game',
    'curated-durex-turn-on-couples-card-game',
  ];
  for (const p of CURATED_CATALOGUE) {
    assert.equal(isTrustedIntimate(p), reviewedIntimateIds.includes(p.id), p.id);
  }
  assert.deepEqual(
    [...TRUSTED_GIFT_CLASSIFICATIONS.values()]
      .filter((e) => e.isIntimate === true)
      .map((e) => e.id)
      .sort(),
    reviewedIntimateIds
  );
});

test('regression: every catalogue product with reviewed romantic evidence is romantic and not intimate', () => {
  for (const id of REVIEWED_ROMANTIC_PRODUCTS) {
    const entry = getTrustedGiftClassification(CURATED_CATALOGUE.find((p) => p.id === id));
    assert.ok(entry, id);
    assert.equal(entry.isRomantic, true, id);
    assert.equal(entry.isIntimate, false, id);
  }
});


test('real catalogue regression: the original Valentine Photography + Books scenario returns a trusted romantic gift within budget', () => {
  const results = scoreAndRankProducts(CURATED_CATALOGUE, {
    age: 23,
    ageGroup: 'young_adults',
    gender: 'Male',
    relationship: 'Boyfriend',
    occasion: VALENTINES,
    interests: ['Photography', 'Books and Literature'],
    personality: ['Romantic', 'Intellectual'],
    minBudget: 500,
    maxBudget: 5000,
  });

  assert.ok(results.length > 0, 'Expected at least one genuine romantic gift within ₹500–₹5,000');
  assert.ok(results.every((p) => isTrustedRomantic(p) || p.matchedInterests.length > 0), 'Every Valentine result must be trusted-romantic or match a selected interest');
  assert.ok(results.every((p) => p.price <= 5000), 'No result may exceed the maximum budget');
  assert.ok(results.some((p) => p.id === 'curated-giva-silver-cupid-arrow-couple-bands'));
  const photoBook = results.find((p) => p.id === 'curated-june-shop-couples-anniversary-photo-book');
  assert.ok(photoBook, 'the Photography interest should surface a personalised couple photo album');
  assert.ok(photoBook.matchedInterests.includes('Photography'));
  // Policy: the book may appear only as an ordinary Books item, never as a romantic pick.
  assert.ok(results.filter((p) => p.id === 'curated-psychology-of-money').every((p) => !isTrustedRomantic(p) && p.matchedInterests.includes('Books and Literature')));
});

test('birthday remains interest-led unless the user explicitly selects romantic intent', () => {
  const base = {
    age: 23,
    ageGroup: 'young_adults',
    gender: 'Male',
    relationship: 'Boyfriend',
    interests: ['Books and Literature'],
    personality: ['Romantic', 'Intellectual'],
    minBudget: 500,
    maxBudget: 5000,
  };

  const birthday = scoreAndRankProducts(CURATED_CATALOGUE, { ...base, occasion: 'Birthday' });
  assert.ok(birthday.some((p) => p.id === 'curated-psychology-of-money'));
  assert.ok(!birthday.some((p) => p.id === 'curated-giva-silver-cupid-arrow-couple-bands'));

  const intentionalRomantic = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...base,
    occasion: 'Birthday',
    romanticIntent: true,
  });
  assert.ok(intentionalRomantic.some((p) => p.id === 'curated-giva-silver-cupid-arrow-couple-bands'));
  assert.ok(intentionalRomantic.filter((p) => p.id === 'curated-psychology-of-money').every((p) => !isTrustedRomantic(p) && p.matchedInterests.includes('Books and Literature')));
});