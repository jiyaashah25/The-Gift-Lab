import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isIntimateRecipientEligible,
  isValentinesDayOccasion,
  scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import {
  isTrustedIntimate,
  isTrustedRomantic,
} from '../src/services/products/trustedGiftClassifications.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const romanticRing = CURATED_CATALOGUE.find(
  (product) => product.id === 'curated-giva-silver-cupid-arrow-couple-bands'
);

const basePreferences = {
  ageGroup: 'young_adults',
  gender: 'Male',
  relationship: 'Boyfriend',
  occasion: "Valentine's Day",
  interests: ['Photography', 'Books and Literature'],
  personality: ['Romantic', 'Intellectual'],
  minBudget: 500,
  maxBudget: 5000,
};

test('intimate eligibility requires an exact integer age of at least 21', () => {
  for (const age of [21, 22, 35, 120]) {
    assert.equal(isIntimateRecipientEligible({ age, relationship: 'Boyfriend' }), true);
  }
  for (const age of [undefined, null, 0, 20, 20.5, '21', NaN]) {
    assert.equal(isIntimateRecipientEligible({ age, relationship: 'Boyfriend' }), false);
  }
});

test('intimate eligibility requires one of the four exact permitted relationships', () => {
  for (const relationship of ['Boyfriend', 'Girlfriend', 'Husband', 'Wife']) {
    assert.equal(isIntimateRecipientEligible({ age: 21, relationship }), true);
  }
  for (const relationship of ['Partner', 'Fiancé / Fiancée', 'Best Friend', 'Friend', 'Other', 'Brother']) {
    assert.equal(isIntimateRecipientEligible({ age: 21, relationship }), false);
  }
});

test('Valentine occasion detection is independent of recipient personality', () => {
  assert.equal(isValentinesDayOccasion("Valentine's Day"), true);
  assert.equal(isValentinesDayOccasion('valentines day'), true);
  assert.equal(isValentinesDayOccasion('Birthday'), false);
});

test('the real catalogue returns a trusted romantic product for the original Valentine scenario', () => {
  assert.ok(romanticRing);
  const results = scoreAndRankProducts(CURATED_CATALOGUE, basePreferences);
  assert.ok(results.length > 0);
  assert.ok(results.every((product) => isTrustedRomantic(product) || product.matchedInterests.length > 0));
  assert.ok(results.every((product) => product.price <= 5000));
  assert.ok(results.some((product) => product.id === romanticRing.id));
  assert.equal(isTrustedIntimate(romanticRing), false);
});

test('romantic gifts remain eligible for a younger adult when existing age rules allow them', () => {
  const results = scoreAndRankProducts([romanticRing], {
    ...basePreferences,
    age: 18,
    ageGroup: 'young_adults',
  });
  assert.equal(results.length, 1);
  assert.equal(isTrustedIntimate(results[0]), false);
});

test('ordinary partner birthdays remain interest-led unless romantic intent is explicit', () => {
  const book = CURATED_CATALOGUE.find((product) => product.id === 'curated-psychology-of-money');
  assert.ok(book);

  const ordinaryBirthday = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...basePreferences,
    occasion: 'Birthday',
    interests: ['Books and Literature'],
    romanticIntent: false,
  });
  assert.ok(ordinaryBirthday.some((product) => product.id === book.id));
  assert.ok(!ordinaryBirthday.some((product) => product.id === romanticRing.id));

  const explicitlyRomanticBirthday = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...basePreferences,
    occasion: 'Birthday',
    interests: ['Books and Literature'],
    romanticIntent: true,
  });
  assert.ok(explicitlyRomanticBirthday.some((product) => product.id === romanticRing.id));
  assert.ok(explicitlyRomanticBirthday.filter((product) => product.id === book.id).every((product) => !isTrustedRomantic(product) && product.matchedInterests.includes('Books and Literature')));
});