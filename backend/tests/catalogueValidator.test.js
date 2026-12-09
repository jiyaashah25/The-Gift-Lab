import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import {
  CATALOGUE_CATEGORY_TARGETS,
  CATALOGUE_TARGET_COUNT,
  validateCatalogueProducts,
} from '../src/services/products/catalogueValidator.js';

test('curated catalogue validates source-verified prices without promoting indicative prices', () => {
  const result = validateCatalogueProducts(CURATED_CATALOGUE);

  assert.equal(result.valid, true);
  assert.equal(result.summary.totalRecords, 139);
  assert.equal(result.summary.uniqueRecords, 139);
  assert.equal(result.summary.verifiedPriceCount, 65);
  assert.equal(result.summary.validVerifiedProductCount, 65);
  assert.equal(result.summary.indicativePriceCount, 74);
  assert.equal(result.summary.targetCount, CATALOGUE_TARGET_COUNT);
  assert.equal(result.summary.targetShortfall, 435);
  assert.equal(result.summary.recordShortfall, 361);
  assert.equal(result.summary.targetMet, false);
  assert.equal(
    Object.values(CATALOGUE_CATEGORY_TARGETS).reduce((total, target) => total + target, 0),
    500
  );
  assert.equal(Object.values(result.summary.categoryCounts).reduce((total, count) => total + count, 0), 139);
  assert.equal(Object.values(result.summary.verifiedCategoryCounts).reduce((total, count) => total + count, 0), 65);
});

test('Batch 1 retains source identity and corrects feed-derived category false positives', () => {
  const batch = CURATED_CATALOGUE
    .filter((product) => product.source === 'shopify-storefront-api')
    .slice(0, 39);
  const byId = new Map(batch.map((product) => [product.id, product]));

  assert.equal(batch.length, 39);
  assert.ok(
    batch.every(
      (product) =>
        product.priceStatus === 'verified' &&
        product.lastVerifiedAt &&
        product.marketplaceId === product.sourceProductId &&
        product.brand &&
        product.sku &&
        product.productUrl &&
        product.imageUrl
    )
  );
  assert.equal(byId.get('shopify-chumbak-15424014811314').interests[0], 'Coffee and Tea');
  assert.equal(byId.get('shopify-chumbak-7880435269810').interests[0], 'Home Decor');
  assert.equal(byId.get('shopify-chumbak-7821689028786').interests[0], 'Home Decor');
  assert.equal(byId.get('shopify-crossword-8236910084313').interests[0], 'Food and Cooking');
  assert.equal(byId.get('shopify-ugaoo-6941156704388').interests[0], 'Gardening and Nature');
  assert.ok(!byId.get('shopify-chumbak-15424014811314').interests.includes('Pets'));
  assert.ok(!byId.get('shopify-chumbak-7880435269810').interests.includes('Pets'));
  assert.ok(!byId.get('shopify-ugaoo-6941156704388').interests.includes('Pets'));
  assert.deepEqual(byId.get('shopify-giva-8844405670050').relationshipTags, ['Partner']);
  assert.deepEqual(byId.get('shopify-giva-8844405670050').giftingIntentTags, [
    'romantic',
    'couple gifts',
    'meaningful jewellery',
  ]);
});

test('Batch 2 adds unique source products with evidence-based categories and price status', () => {
  const batchTwoIds = new Set([
    'shopify-crossword-9743373500633',
    'shopify-crossword-9371744108761',
    'shopify-crossword-9743339421913',
    'shopify-heads-up-for-tails-15558854770750',
    'shopify-heads-up-for-tails-7815562756158',
    'shopify-mamaearth-8530057920559',
    'shopify-crossword-8872335278297',
    'shopify-ugaoo-6940420243588',
    'shopify-ugaoo-6941123051652',
    'shopify-ugaoo-6940828795012',
    'shopify-ugaoo-6940956590212',
    'shopify-ugaoo-6941171187844',
    'shopify-crossword-9369755582681',
    'shopify-crossword-8935484424409',
    'shopify-crossword-8135411564761',
    'shopify-crossword-9173565341913',
    'shopify-giva-7936141099170',
    'shopify-giva-9271346725026',
    'shopify-giva-7730221023394',
    'shopify-vahdam-10743433091',
    'shopify-blue-tokai-9516855880',
    'shopify-heads-up-for-tails-15566158168126',
    'shopify-heads-up-for-tails-15556382490686',
    'shopify-heads-up-for-tails-15556327833662',
    'shopify-boldfit-7863371169879',
    'shopify-boldfit-7850608361559',
    'shopify-boldfit-7850608263255',
  ]);
  const batchTwo = CURATED_CATALOGUE.filter((product) => batchTwoIds.has(product.id));
  const byId = new Map(batchTwo.map((product) => [product.id, product]));

  assert.equal(batchTwo.length, 27);
  assert.ok(batchTwo.every((product) => product.source === 'shopify-storefront-api'));
  assert.ok(
    batchTwo.every(
      (product) =>
        product.marketplaceId === product.sourceProductId &&
        product.productUrl.startsWith('https://') &&
        product.imageUrl.startsWith('https://')
    )
  );
  assert.equal(batchTwo.filter((product) => product.priceStatus === 'verified').length, 17);
  assert.equal(batchTwo.filter((product) => product.priceStatus === 'indicative').length, 10);
  assert.equal(byId.get('shopify-crossword-9743373500633').interests[0], 'Cars and Automobiles');
  assert.equal(byId.get('shopify-crossword-9371744108761').interests[0], 'Cars and Automobiles');
  assert.equal(byId.get('shopify-crossword-9743339421913').interests[0], 'DIY and Crafts');
  assert.equal(byId.get('shopify-heads-up-for-tails-15558854770750').interests[0], 'Personalised Gifts');
  assert.equal(byId.get('shopify-mamaearth-8530057920559').interests[0], 'Makeup');
  assert.equal(byId.get('shopify-crossword-8872335278297').interests[0], 'Art and Creativity');
  assert.equal(byId.get('shopify-giva-7936141099170').priceStatus, 'indicative');
  assert.ok(!byId.get('shopify-giva-7936141099170').interests.includes('Luxury and Lifestyle'));
  assert.ok(batchTwo.every((product) => !product.relationshipTags?.length));
  assert.ok(batchTwo.every((product) => !product.personalityTags?.length));
  assert.ok(batchTwo.every((product) => !product.occasionTags?.length));
});

test('Batch 3 preserves approved product identities and evidence-based metadata', () => {
  const batchThreeIds = [
    'shopify-boat-7394197667938',
    'shopify-noise-7840635945047',
    'shopify-noise-7850342907991',
    'shopify-noise-7717235064919',
    'shopify-mokobara-7777414021190',
    'shopify-mokobara-10337111212102',
    'shopify-mokobara-10316863701062',
    'shopify-boldfit-7763447283799',
    'shopify-blue-tokai-6708087062583',
    'shopify-crossword-10471875674329',
    'curated-brustro-watercolour-pan-set-42',
    'curated-itsy-bitsy-acrylic-paint-set-26',
  ];
  const batchThree = CURATED_CATALOGUE.filter((product) => batchThreeIds.includes(product.id));
  const byId = new Map(batchThree.map((product) => [product.id, product]));

  assert.equal(batchThree.length, 12);
  assert.deepEqual(
    batchThree.map((product) => product.id).sort(),
    [...batchThreeIds].sort()
  );
  assert.equal(new Set(CURATED_CATALOGUE.map((product) => product.id)).size, CURATED_CATALOGUE.length);
  assert.equal(byId.get('shopify-boat-7394197667938').sku, '8905650068719');
  assert.equal(byId.get('shopify-mokobara-7777414021190').sku, 'TSACLB12CTL22001');
  assert.equal(byId.get('shopify-noise-7850342907991').priceStatus, 'indicative');
  assert.deepEqual(byId.get('shopify-blue-tokai-6708087062583').interests, ['Fashion and Accessories']);
  assert.equal(byId.get('shopify-crossword-10471875674329').minAge, undefined);
  assert.equal(byId.get('shopify-crossword-10471875674329').maxAge, undefined);
  assert.ok(batchThree.every((product) => product.lastVerifiedAt === '2026-12-09'));
});

test('catalogue validation rejects duplicate identities and invalid product data', () => {
  const source = CURATED_CATALOGUE[0];
  const duplicate = {
    ...source,
    id: 'duplicate-product-id',
    productUrl: `${source.productUrl}?utm_source=duplicate`,
  };
  const invalid = {
    ...CURATED_CATALOGUE[1],
    id: '',
    title: ' ',
    description: '',
    price: 0,
    productUrl: 'https://www.amazon.in/s?k=product',
    imageUrl: '/assets/gifts/placeholder.svg',
    interests: ['Unknown Category'],
  };

  const result = validateCatalogueProducts([source, duplicate, invalid]);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.field === 'identity'));
  assert.ok(result.errors.some((error) => error.field === 'id'));
  assert.ok(result.errors.some((error) => error.field === 'price'));
  assert.ok(result.errors.some((error) => error.field === 'productUrl'));
  assert.ok(result.errors.some((error) => error.field === 'imageUrl'));
  assert.ok(result.errors.some((error) => error.field === 'interests'));
});

test('verified prices require a verification date; indicative prices remain warnings', () => {
  const source = CURATED_CATALOGUE[0];
  const verifiedWithoutDate = { ...source, priceStatus: 'verified', lastVerifiedAt: null };
  const result = validateCatalogueProducts([source, verifiedWithoutDate]);

  assert.equal(result.valid, false);
  assert.equal(result.summary.indicativePriceCount, 1);
  assert.equal(result.summary.verifiedPriceCount, 1);
  assert.ok(result.errors.some((error) => error.field === 'lastVerifiedAt'));
  assert.ok(result.warnings.some((warning) => warning.id === source.id));
});
