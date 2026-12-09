import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRelationshipCompatible,
  scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const RING_ID = 'shopify-giva-8844405670050';
const ring = CURATED_CATALOGUE.find((p) => p.id === RING_ID);

const basePrefs = {
  ageGroup: 'adults',
  gender: 'Other',
  interests: ['Jewellery'],
  personality: ['Sentimental'],
  minBudget: 500,
  maxBudget: 10000,
};

const eligibleFor = (product, relationship, occasion = 'Birthday', extra = {}) =>
  scoreAndRankProducts([product], { ...basePrefs, relationship, occasion, ...extra }).length > 0;

function synthetic(id, overrides = {}) {
  return {
    id,
    title: `Synthetic ${id}`,
    description: 'Synthetic relationship test product',
    category: 'Jewellery & Accessories',
    interests: ['Jewellery'],
    personalityTags: ['Sentimental'],
    occasionTags: ['Birthday'],
    relationshipTags: [],
    giftingIntentTags: ['thoughtful', 'personalized'],
    price: 1500,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    imageUrl: '/assets/gifts/placeholder.svg',
    productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
    merchant: 'Amazon',
    ...overrides,
  };
}

// ---------- GIVA Partner-only couple ring ----------

test('1. Partner-only couple ring is excluded for Best Friend + Birthday', () => {
  assert.ok(ring, 'couple ring must exist in the catalogue');
  assert.deepEqual(ring.relationshipTags, ['Partner']);
  assert.equal(eligibleFor(ring, 'Best Friend', 'Birthday'), false);
});

test('2. Partner-only couple ring is excluded for Best Friend + Anniversary', () => {
  assert.equal(eligibleFor(ring, 'Best Friend', 'Anniversary'), false);
});

test('3. Partner-only couple ring is excluded for Mother + Anniversary', () => {
  assert.equal(eligibleFor(ring, 'Mother', 'Anniversary'), false);
});

test('4. Partner-only couple ring remains eligible for Partner + Birthday', () => {
  assert.equal(eligibleFor(ring, 'Partner', 'Birthday'), true);
});

// ---------- multi-tag products ----------

test('5. A product tagged Partner + Best Friend is eligible for both selected relationships', () => {
  const dual = synthetic('dual-partner-bestfriend', {
    relationshipTags: ['Partner', 'Best Friend'],
  });
  assert.equal(eligibleFor(dual, 'Partner'), true);
  assert.equal(eligibleFor(dual, 'Best Friend'), true);
  assert.equal(eligibleFor(dual, 'Mother'), false);
});

// ---------- neutral behaviour without relationship tags ----------

test('6. A product with no relationshipTags stays neutral and is not excluded by relationship', () => {
  const untagged = synthetic('untagged');
  assert.equal(isRelationshipCompatible(untagged, 'Best Friend'), true);
  assert.equal(isRelationshipCompatible(untagged, 'Mother'), true);
  assert.equal(eligibleFor(untagged, 'Best Friend'), true);
  assert.equal(eligibleFor(untagged, 'Mother'), true);
});

test('6b. Unrecognised relationship labels are treated as neutral, not as a mismatch', () => {
  const unknownTag = synthetic('unknown-tag', { relationshipTags: ['Unrelated Relationship'] });
  assert.equal(isRelationshipCompatible(unknownTag, 'Best Friend'), true);
});

// ---------- fallback signals cannot bypass an explicit mismatch ----------

test('7. Interest, personality, occasion and intent fallbacks cannot bypass an explicit incompatible tag', () => {
  const strongFallbacks = synthetic('fallback-heavy', {
    interests: ['Jewellery'],
    personalityTags: ['Sentimental', 'Romantic'],
    occasionTags: ['Birthday', 'Anniversary'],
    giftingIntentTags: ['romantic', 'couple gifts', 'meaningful jewellery', 'sentimental'],
    relationshipTags: ['Partner'],
  });
  assert.equal(eligibleFor(strongFallbacks, 'Best Friend', 'Birthday'), false);
  assert.equal(eligibleFor(strongFallbacks, 'Friend', 'Anniversary'), false);
  assert.equal(eligibleFor(strongFallbacks, 'Partner', 'Anniversary'), true);
});

test('7b. The interest-based fallback cannot admit a product explicitly tagged for another relationship', () => {
  const interestOnly = synthetic('interest-fallback', {
    interests: ['Jewellery'],
    giftingIntentTags: ['interest-based'],
    relationshipTags: ['Partner'],
  });
  assert.equal(
    eligibleFor(interestOnly, 'Best Friend', 'Birthday', { interests: ['Jewellery'] }),
    false
  );
});

// ---------- alias handling ----------

test('"Other" is an unspecified recipient and applies no explicit relationship gate', () => {
  assert.equal(isRelationshipCompatible(ring, 'Other'), true);
  assert.equal(isRelationshipCompatible(ring, ''), true);
  // A product with otherwise-suitable metadata stays eligible for an unspecified recipient even when explicitly tagged.
  const tagged = synthetic('tagged-for-other', { relationshipTags: ['Partner'] });
  assert.equal(eligibleFor(tagged, 'Other', 'Birthday'), true);
});

test('Aliases remain intact: Wife is compatible with Partner-tagged products', () => {
  assert.equal(isRelationshipCompatible(ring, 'Wife'), true);
});

test('Labels are normalised for casing, accents and punctuation', () => {
  const fiance = synthetic('fiance', { relationshipTags: ['Fiancé / Fiancée'] });
  assert.equal(isRelationshipCompatible(fiance, 'fiancé / fiancée'), true);
  assert.equal(isRelationshipCompatible(fiance, 'Fiance Fiancee'), true);
  assert.equal(isRelationshipCompatible(fiance, 'Mother'), false);
});

test('Friend alias is unchanged: a Best Friend-tagged product stays compatible with Friend', () => {
  const bestFriend = synthetic('bf-only', { relationshipTags: ['Best Friend'] });
  assert.equal(isRelationshipCompatible(bestFriend, 'Friend'), true);
});

// ---------- preserved catalogue records ----------

test('8. Sony DualSense keeps all eight recipient tags and stays eligible for compatible recipients', () => {
  const sony = CURATED_CATALOGUE.find((p) => p.id === 'curated-sony-dualsense');
  assert.ok(sony);
  assert.deepEqual(
    [...sony.relationshipTags].sort(),
    ['Best Friend', 'Boyfriend', 'Brother', 'Friend', 'Husband', 'Male Friend', 'Partner', 'Son'].sort()
  );
  for (const relationship of ['Partner', 'Husband', 'Boyfriend', 'Brother', 'Best Friend', 'Friend', 'Male Friend', 'Son']) {
    assert.equal(isRelationshipCompatible(sony, relationship), true, `Sony DualSense should be compatible with ${relationship}`);
  }
  assert.equal(isRelationshipCompatible(sony, 'Mother'), false);
});

test('9. Barbie Chelsea keeps Granddaughter and its four other recipient tags', () => {
  const barbie = CURATED_CATALOGUE.find((p) => p.id === 'curated-crossword-barbie-chelsea-doll');
  assert.ok(barbie);
  assert.deepEqual(
    [...barbie.relationshipTags].sort(),
    ['Cousin', 'Daughter', 'Granddaughter', 'Niece', 'Sister'].sort()
  );
  // Granddaughter is recognised by the backend profile, so it is a valid compatible tag, not a neutral one.
  assert.equal(isRelationshipCompatible(barbie, 'Granddaughter'), true);
  assert.equal(isRelationshipCompatible(barbie, 'Sister'), true);
  assert.equal(isRelationshipCompatible(barbie, 'Son'), false);
});

test('10. Xiaomi Power Bank no longer lists Travel enthusiast as a relationship but keeps it as a personality', () => {
  const mi = CURATED_CATALOGUE.find((p) => p.id === 'curated-mi-powerbank-20k');
  assert.ok(mi);
  assert.equal(mi.relationshipTags.includes('Travel enthusiast'), false);
  assert.ok(mi.personalityTags.includes('Travel enthusiast'));
  assert.deepEqual(
    [...mi.relationshipTags].sort(),
    ['Brother', 'Classmate', 'Colleague', 'Father', 'Friend', 'Roommate', 'Sister'].sort()
  );
  assert.deepEqual(mi.interests, ['Technology and Gadgets', 'Technology', 'Travel and Adventure']);
});

// ---------- end-to-end through scoreAndRankProducts ----------

test('Sony DualSense is returned by scoreAndRankProducts for Best Friend and Partner', () => {
  const sony = CURATED_CATALOGUE.find((p) => p.id === 'curated-sony-dualsense');
  assert.ok(sony);
  for (const relationship of ['Best Friend', 'Partner']) {
    const results = scoreAndRankProducts([sony], {
      ageGroup: 'adults',
      gender: 'Other',
      interests: ['Gaming'],
      personality: ['Gamer'],
      relationship,
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 10000,
    });
    assert.equal(results.length, 1, `Sony DualSense should be returned for ${relationship}`);
    assert.equal(results[0].id, 'curated-sony-dualsense');
  }
});

test('Barbie Chelsea is returned by scoreAndRankProducts for Granddaughter at the backend level', () => {
  const barbie = CURATED_CATALOGUE.find((p) => p.id === 'curated-crossword-barbie-chelsea-doll');
  assert.ok(barbie);
  const results = scoreAndRankProducts([barbie], {
    ageGroup: 'adults',
    gender: 'Other',
    interests: ['Experiences and Activities'],
    personality: ['Playful'],
    relationship: 'Granddaughter',
    occasion: 'Birthday',
    minBudget: 100,
    maxBudget: 10000,
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'curated-crossword-barbie-chelsea-doll');
  assert.deepEqual(
    [...barbie.relationshipTags].sort(),
    ['Cousin', 'Daughter', 'Granddaughter', 'Niece', 'Sister'].sort()
  );
});

test('Barbie Chelsea is excluded by scoreAndRankProducts for a recipient none of its tags cover', () => {
  const barbie = CURATED_CATALOGUE.find((p) => p.id === 'curated-crossword-barbie-chelsea-doll');
  const results = scoreAndRankProducts([barbie], {
    ageGroup: 'adults',
    gender: 'Other',
    interests: ['Experiences and Activities'],
    personality: ['Playful'],
    relationship: 'Son',
    occasion: 'Birthday',
    minBudget: 100,
    maxBudget: 10000,
  });
  assert.equal(results.length, 0);
});
