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
  assert.equal(result.summary.totalRecords, 204); // +1 verified OMGS photobook
  assert.equal(result.summary.uniqueRecords, 204);
  assert.equal(result.summary.verifiedPriceCount, 125);
  assert.equal(result.summary.validVerifiedProductCount, 125);
  assert.equal(result.summary.indicativePriceCount, 79);
  assert.equal(result.summary.targetCount, CATALOGUE_TARGET_COUNT);
  assert.equal(result.summary.targetShortfall, 375);
  assert.equal(result.summary.recordShortfall, 296);
  assert.equal(result.summary.targetMet, false);
  assert.equal(
    Object.values(CATALOGUE_CATEGORY_TARGETS).reduce((total, target) => total + target, 0),
    500
  );
  assert.equal(Object.values(result.summary.categoryCounts).reduce((total, count) => total + count, 0), 204);
  assert.equal(Object.values(result.summary.verifiedCategoryCounts).reduce((total, count) => total + count, 0), 125);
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

test('Batch 4 appends 13 unique verified products with corrected evidence-based metadata', () => {
  const batchFourIds = [
    'shopify-boat-10396802711650',
    'shopify-blue-tokai-7400565276727',
    'shopify-blue-tokai-7400553938999',
    'shopify-blue-tokai-7519805866039',
    'shopify-blue-tokai-7519561580599',
    'shopify-chumbak-15424014024882',
    'shopify-chumbak-15597863698610',
    'shopify-bombay-shaving-company-7339676205210',
    'shopify-giva-9243823505570',
    'shopify-giva-9243822031010',
    'shopify-giva-7937639841954',
    'shopify-giva-8905731080354',
    'shopify-giva-9238949298338',
  ];
  const batchFour = CURATED_CATALOGUE.filter((product) => batchFourIds.includes(product.id));
  const byId = new Map(batchFour.map((product) => [product.id, product]));

  assert.equal(batchFour.length, 13);
  assert.deepEqual(
    batchFour.map((product) => product.id).sort(),
    [...batchFourIds].sort()
  );
  assert.equal(new Set(CURATED_CATALOGUE.map((product) => product.id)).size, CURATED_CATALOGUE.length);
  assert.ok(
    batchFour.every(
      (product) =>
        product.priceStatus === 'verified' &&
        product.lastVerifiedAt === '2026-12-09' &&
        product.source === 'shopify-storefront-api' &&
        product.marketplaceId === product.sourceProductId &&
        product.productUrl.startsWith('https://') &&
        product.imageUrl.startsWith('https://') &&
        product.minAge === undefined &&
        product.maxAge === undefined &&
        !product.personalityTags?.length &&
        !product.occasionTags?.length &&
        !product.relationshipTags?.length
    )
  );
  assert.equal(byId.get('shopify-boat-10396802711650').sku, '8905650134612');
  assert.equal(byId.get('shopify-boat-10396802711650').interests[0], 'Anime and Pop Culture');
  assert.equal(byId.get('shopify-blue-tokai-7400565276727').interests[0], 'Coffee and Tea');
  assert.equal(byId.get('shopify-blue-tokai-7400553938999').interests[0], 'Coffee and Tea');
  assert.equal(byId.get('shopify-chumbak-15424014024882').interests[0], 'Home Decor');
  assert.equal(byId.get('shopify-chumbak-15597863698610').interests[0], 'Home Decor');
  assert.deepEqual(byId.get('shopify-bombay-shaving-company-7339676205210').genderTags, ['male']);
  assert.deepEqual(byId.get('shopify-giva-9243823505570').genderTags, ['male']);
  assert.deepEqual(byId.get('shopify-giva-7937639841954').genderTags, ['female']);
  assert.deepEqual(byId.get('shopify-giva-9238949298338').interests, ['Jewellery', 'Luxury and Lifestyle']);
});

test('Batch 5 appends 24 approved unique verified products and excludes fixed-size ring', () => {
  const batchFiveIds = [
    'shopify-noise-7905489190999',
    'shopify-noise-7856632725591',
    'shopify-noise-7841349763159',
    'shopify-boat-10396581658722',
    'shopify-boat-10362276708450',
    'shopify-snitch-10423716806818',
    'shopify-snitch-10390334963874',
    'shopify-snitch-10439407632546',
    'shopify-mokobara-10386383077446',
    'shopify-giva-8933971755170',
    'shopify-giva-9286799458466',
    'shopify-mokobara-10335176458310',
    'shopify-giva-8676028481698',
    'shopify-giva-8546890612898',
    'shopify-giva-6843607416994',
    'shopify-crossword-9728794427609',
    'shopify-crossword-9728794656985',
    'shopify-crossword-9389133693145',
    'shopify-ant-esports-10480867770659',
    'shopify-ant-esports-10416709796131',
    'shopify-ant-esports-10484981268771',
    'shopify-crossword-10358908092633',
    'shopify-crossword-9371749155033',
    'shopify-chumbak-15419227930802',
  ];
  const batchFive = CURATED_CATALOGUE.filter((product) => batchFiveIds.includes(product.id));
  const byId = new Map(batchFive.map((product) => [product.id, product]));

  assert.equal(batchFive.length, 24);
  assert.deepEqual(
    batchFive.map((product) => product.id).sort(),
    [...batchFiveIds].sort()
  );
  assert.equal(new Set(CURATED_CATALOGUE.map((product) => product.id)).size, CURATED_CATALOGUE.length);
  assert.equal(CURATED_CATALOGUE.some((product) => product.id === 'shopify-giva-9326657863842'), false);
  assert.ok(
    batchFive.every(
      (product) =>
        product.priceStatus === 'verified' &&
        product.lastVerifiedAt === '2026-12-09' &&
        product.source === 'shopify-storefront-api' &&
        product.marketplaceId === product.sourceProductId &&
        product.productUrl.startsWith('https://') &&
        product.imageUrl.startsWith('https://') &&
        !product.personalityTags?.length &&
        !product.occasionTags?.length &&
        !product.relationshipTags?.length
    )
  );
  assert.deepEqual(byId.get('shopify-mokobara-10335176458310').interests, [
    'Travel and Adventure',
    'Fashion and Accessories',
  ]);
  assert.equal(byId.get('shopify-chumbak-15419227930802').category, 'Home Decor');
  assert.deepEqual(byId.get('shopify-chumbak-15419227930802').interests, [
    'Home Decor',
    'Art and Creativity',
  ]);
  assert.equal(byId.get('shopify-crossword-9728794427609').interests[0], 'Experiences and Activities');
  assert.equal(byId.get('shopify-crossword-9728794427609').minAge, 14);
  assert.equal(byId.get('shopify-crossword-9728794656985').interests[0], 'Experiences and Activities');
  assert.equal(byId.get('shopify-crossword-9389133693145').interests[0], 'Experiences and Activities');
  assert.equal(byId.get('shopify-giva-8676028481698').interests[0], 'Personalised Gifts');
  assert.deepEqual(byId.get('shopify-giva-8676028481698').genderTags, ['male']);
  assert.equal(byId.get('shopify-giva-8546890612898').interests[0], 'Personalised Gifts');
  assert.equal(byId.get('shopify-giva-6843607416994').interests[0], 'Personalised Gifts');
  assert.deepEqual(byId.get('shopify-giva-6843607416994').genderTags, ['female']);
  assert.equal(byId.get('shopify-ant-esports-10480867770659').sku, null);
  assert.equal(byId.get('shopify-ant-esports-10484981268771').sku, null);
});

test('Batch 6 appends 19 unique verified Anime and Pop Culture products', () => {
  const batchSixIds = [
    'shopify-boat-7377054826594',
    'shopify-boat-7381717221474',
    'shopify-boat-7457311752290',
    'shopify-crossword-9728816349401',
    'shopify-crossword-9371761672409',
    'shopify-crossword-9371761541337',
    'shopify-crossword-9220254302425',
    'shopify-crossword-10462948491481',
    'shopify-crossword-9793363968217',
    'shopify-crossword-8166987497689',
    'shopify-crossword-8184245059801',
    'shopify-crossword-9849632882905',
    'shopify-crossword-8165914214617',
    'shopify-crossword-8246872146137',
    'shopify-crossword-8185821167833',
    'shopify-crossword-9196947341529',
    'shopify-crossword-9282992439513',
    'shopify-crossword-9196942786777',
    'shopify-crossword-9350641090777',
  ];
  const batchSix = CURATED_CATALOGUE.filter((product) => batchSixIds.includes(product.id));

  assert.equal(batchSix.length, 19);
  assert.deepEqual(
    batchSix.map((product) => product.id).sort(),
    [...batchSixIds].sort()
  );
  assert.equal(new Set(CURATED_CATALOGUE.map((product) => product.id)).size, CURATED_CATALOGUE.length);
  assert.ok(
    batchSix.every(
      (product) =>
        product.interests[0] === 'Anime and Pop Culture' &&
        product.priceStatus === 'verified' &&
        product.lastVerifiedAt === '2026-12-09' &&
        product.source === 'shopify-storefront-api' &&
        product.marketplaceId === product.sourceProductId &&
        product.sku &&
        product.productUrl.startsWith('https://') &&
        product.imageUrl.startsWith('https://') &&
        !product.personalityTags?.length &&
        !product.occasionTags?.length &&
        !product.relationshipTags?.length
    )
  );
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