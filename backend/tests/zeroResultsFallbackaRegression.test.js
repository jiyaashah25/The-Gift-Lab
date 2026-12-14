import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildInterestFallback,
    evaluateAgeSuitability,
    FALLBACK_GROUP_LABEL,
    FALLBACK_MAX_ITEMS,
    isIntimateRecipientEligible,
    rankRecommendationsWithFallback,
    scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import { discoverProducts } from '../src/services/products/productDiscoveryService.js';
import { getCuratedProducts } from '../src/services/products/firestoreCatalogueService.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { INTIMATE_CATALOGUE } from '../src/services/products/intimateCatalogueData.js';
import {
    getIntimateClassificationStatus,
    TRUSTED_GIFT_CLASSIFICATIONS,
} from '../src/services/products/trustedGiftClassifications.js';
import { isValidMerchantUrl } from '../src/services/products/productNormalizer.js';

const INTIMATE_IDS = new Set(INTIMATE_CATALOGUE.map((product) => product.id));
const isIntimate = (product) => INTIMATE_IDS.has(product.id);

// ---------- fixtures ----------

const base = {
    description: 'A test gift',
    category: 'Gift',
    interests: [],
    personalityTags: [],
    occasionTags: [],
    relationshipTags: [],
    giftingIntentTags: [],
    price: 1000,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    imageUrl: '/assets/gifts/placeholder.svg',
    productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
    merchant: 'Amazon',
};

function product(id, overrides = {}) {
    return { ...base, id, title: `Test product ${id}`, ...overrides };
}

/** An anniversary-friendly stationery gift: an adjacent category for "Books and Literature". */
function stationery(id, overrides = {}) {
    return product(id, {
        title: `Anniversary journal ${id}`,
        interests: ['Stationery'],
        occasionTags: ['Anniversary'],
        personalityTags: ['Romantic', 'Trendy'],
        relationshipTags: ['Boyfriend', 'Partner'],
        ...overrides,
    });
}

/** The exact preferences from the production bug report. Age 19 sits in the quiz's Teens bucket (13-19). */
const reportedCase = {
    age: 19,
    ageGroup: 'teens',
    gender: 'Male',
    interests: ['Luxury and Lifestyle', 'Books and Literature'],
    subInterests: [],
    personality: ['Trendy', 'Romantic'],
    relationship: 'Boyfriend',
    occasion: 'Anniversary',
    romanticIntent: false,
    minBudget: 100,
    maxBudget: 8000,
    notes: '',
    allowBroaderSuggestions: false,
};

const noopSearcher = async () => ({ products: [], status: { provider: 'test', configured: false, used: false } });
const noAi = { keywords: [], productTypes: [], categories: [] };

/** Real discovery + real local catalogue, with live merchant adapters stubbed so tests stay offline. */
async function discoverFromRealCatalogue(preferences) {
    return discoverProducts(noAi, preferences, {
        flipkartSearcher: noopSearcher,
        shopifySearcher: noopSearcher,
        curatedProductLoader: () => getCuratedProducts({ firebaseInitialized: false }),
    });
}

async function rankReal(preferences) {
    const { products } = await discoverFromRealCatalogue(preferences);
    return { products, ...rankRecommendationsWithFallback(products, preferences, noAi, 6) };
}

// ---------- 1. the exact reported case ----------

test('REPORTED CASE: 19-year-old boyfriend, anniversary, Luxury + Books, Rs 100-8000 returns products', async () => {
    const { recommendations, groupedRecommendations, fallbackUsed } = await rankReal(reportedCase);

    assert.ok(recommendations.length > 0, 'the reported case must not return zero products');
    assert.equal(fallbackUsed, false, 'ordinary strict interest matches exist, so no fallback is needed');
    assert.ok(groupedRecommendations.some((group) => group.items.length > 0));
    for (const item of recommendations) {
        assert.ok(item.price >= 0 && item.price <= 8000, `${item.id} is within budget`);
        assert.ok(isValidMerchantUrl(item.productUrl), `${item.id} has a valid merchant URL`);
        assert.ok(item.matchedInterests.length > 0, `${item.id} matches a selected interest`);
    }
});

test('REPORTED CASE: the 19-year-old never receives an adult catalogue product', async () => {
    const { recommendations } = await rankReal(reportedCase);
    assert.ok(recommendations.length > 0);
    assert.ok(!recommendations.some(isIntimate));
    assert.ok(!recommendations.some((item) => getIntimateClassificationStatus(item) !== 'not-intimate'));

    // Even when the adult interest and romantic intent are explicitly requested.
    const pushy = { ...reportedCase, interests: ['Experiences and Activities'], romanticIntent: true, occasion: "Valentine's Day" };
    const { recommendations: pushyResults } = await rankReal(pushy);
    assert.ok(!pushyResults.some(isIntimate));
});

test('REPORTED CASE: the same result as the equivalent adult-bucket recipient (the age bucket was the cause)', async () => {
    const teens = await rankReal(reportedCase);
    const youngAdult = await rankReal({ ...reportedCase, ageGroup: 'young_adults' });
    assert.deepEqual(
        teens.recommendations.map((item) => item.id),
        youngAdult.recommendations.map((item) => item.id)
    );
});

test('REPORTED CASE: the zero-result cause is not the adult catalogue (removing every adult product changes nothing)', async () => {
    const { products } = await discoverFromRealCatalogue(reportedCase);
    const ordinaryOnly = products.filter((item) => !TRUSTED_GIFT_CLASSIFICATIONS.has(item.id));
    const ranked = scoreAndRankProducts(ordinaryOnly, reportedCase, noAi);
    assert.ok(ranked.length > 0);
});

// ---------- 2. age gate: ordinary products remain available to an exact adult in the Teens bucket ----------

test('unknown-age products are eligible for the Teens bucket only with an exact integer age of 18 or more', () => {
    const unknownAge = product('unknown-age');
    const prefs = (extra) => ({ ageGroup: 'teens', ...extra });
    for (const age of [18, 19]) {
        assert.equal(evaluateAgeSuitability(unknownAge, prefs({ age })).eligible, true, `age ${age}`);
    }
    for (const age of [13, 15, 17]) {
        assert.equal(evaluateAgeSuitability(unknownAge, prefs({ age })).eligible, false, `age ${age}`);
    }
});

test('group-only, missing, decimal and malformed ages keep the strict Teens and Kids behaviour', () => {
    const unknownAge = product('unknown-age');
    for (const age of [undefined, null, 19.5, 18.9, '19', NaN, Infinity, -1, 0, {}, []]) {
        assert.equal(
            evaluateAgeSuitability(unknownAge, { ageGroup: 'teens', age }).eligible,
            false,
            `teens with age ${String(age)} must stay strict`
        );
    }
    // Kids are never relaxed, whatever the age field says.
    for (const age of [undefined, 10, 19, 30]) {
        assert.equal(evaluateAgeSuitability(unknownAge, { ageGroup: 'kids', age }).eligible, false);
    }
});

test('a verified minAge is still enforced against the exact age for an adult in the Teens bucket', () => {
    const preferences = { ageGroup: 'teens', age: 19 };
    assert.equal(evaluateAgeSuitability(product('m18', { minAge: 18 }), preferences).eligible, true);
    assert.equal(evaluateAgeSuitability(product('m19', { minAge: 19 }), preferences).eligible, true);
    assert.equal(evaluateAgeSuitability(product('m20', { minAge: 20 }), preferences).eligible, false);
    assert.equal(evaluateAgeSuitability(product('m21', { minAge: 21 }), preferences).eligible, false);
});

test('ordinary products stay available to under-21 recipients, and a 17-year-old still gets none of them unverified', () => {
    const ordinary = [
        stationery('adult-ok', { interests: ['Books and Literature'] }),
    ];
    const prefs = { ...reportedCase, interests: ['Books and Literature'] };
    assert.equal(scoreAndRankProducts(ordinary, { ...prefs, age: 19 }, noAi).length, 1);
    assert.equal(scoreAndRankProducts(ordinary, { ...prefs, age: 20, ageGroup: 'young_adults' }, noAi).length, 1);
    assert.equal(scoreAndRankProducts(ordinary, { ...prefs, age: 17 }, noAi).length, 0, 'minor with unverified age suitability');
    assert.equal(scoreAndRankProducts(ordinary, { ...prefs, age: undefined }, noAi).length, 0, 'group-only Teens stays strict');
});

// ---------- 3. adult catalogue isolation ----------

const adultBase = {
    adultOptIn: true,
    gender: 'Male',
    interests: ['Experiences and Activities'],
    subInterests: [],
    personality: ['Romantic'],
    relationship: 'Boyfriend',
    occasion: 'Anniversary',
    romanticIntent: false,
    minBudget: 100,
    maxBudget: 8000,
};

function adultIdsFor(preferences) {
    return rankRealSync(preferences).filter(isIntimate).map((item) => item.id);
}

// Synchronous variant: the local catalogue needs no network.
function rankRealSync(preferences) {
    return rankRecommendationsWithFallback(CURATED_CATALOGUE, preferences, noAi, 6).recommendations;
}

test('19-year-old boyfriend on an anniversary receives ordinary recommendations and no adult products', () => {
    const results = rankRealSync({ ...reportedCase });
    assert.ok(results.length > 0);
    assert.deepEqual(adultIdsFor({ ...reportedCase }), []);
});

test('20-year-old boyfriend on Valentine\'s Day receives no adult catalogue products', () => {
    for (const ageGroup of ['teens', 'young_adults']) {
        const prefs = { ...adultBase, ageGroup, age: 20, occasion: "Valentine's Day", romanticIntent: true };
        assert.deepEqual(adultIdsFor(prefs), [], ageGroup);
    }
});

test('21-year-old boyfriend qualifies only with romantic intent, Valentine\'s Day or the Experiences interest', () => {
    const at21 = { ...adultBase, ageGroup: 'young_adults', age: 21 };

    // Each qualifying condition on its own returns the adult catalogue.
    assert.ok(adultIdsFor({ ...at21, interests: ['Experiences and Activities'] }).length > 0, 'Experiences interest');
    assert.ok(adultIdsFor({ ...at21, interests: ['Books and Literature'], romanticIntent: true }).length > 0, 'explicit romantic intent');
    assert.ok(
        adultIdsFor({ ...at21, interests: ['Books and Literature'], occasion: "Valentine's Day" }).length > 0,
        "Valentine's Day"
    );

    // None of the three: a Romantic personality alone must not qualify.
    const none = { ...at21, interests: ['Books and Literature'], personality: ['Romantic', 'Sentimental'], occasion: 'Anniversary' };
    assert.deepEqual(adultIdsFor(none), []);
});

test('the fallback never admits adult products, even for an eligible 21+ boyfriend with no qualifying condition', () => {
    const adultProducts = CURATED_CATALOGUE.filter(isIntimate);
    assert.equal(adultProducts.length, INTIMATE_CATALOGUE.length);

    // Fully eligible recipient (exact age 25, Boyfriend) whose interests match nothing in the adult catalogue,
    // with no romantic intent and no Valentine's Day. Adult products must not enter the fallback pool at all.
    for (const interests of [['Cars and Automobiles'], ['Pets'], ['Stationery'], ['Books and Literature']]) {
        const prefs = {
            ...adultBase,
            ageGroup: 'young_adults',
            age: 25,
            interests,
            personality: ['Romantic'],
            occasion: 'Anniversary',
        };
        // Isolated pool: if an adult product were admitted it would be the only candidate, so it cannot hide behind the cap.
        const ranked = scoreAndRankProducts(adultProducts, prefs, noAi);
        assert.equal(ranked.length, 0, `strict: ${interests}`);
        assert.equal(ranked.fallbackCandidates.length, 0, `adult product collected as fallback candidate for ${interests}`);
        assert.equal(rankRecommendationsWithFallback(adultProducts, prefs, noAi, 6).fallbackUsed, false);

        // Full catalogue: still no adult product anywhere in the fallback candidate pool.
        const full = scoreAndRankProducts(CURATED_CATALOGUE, prefs, noAi);
        assert.ok(!full.fallbackCandidates.some(({ product: candidate }) => isIntimate(candidate)), `${interests}`);
        assert.ok(!rankRecommendationsWithFallback(CURATED_CATALOGUE, prefs, noAi, 6).recommendations.some(isIntimate));
    }
});

test('the same adult products ARE returned strictly to an eligible recipient when a qualifying condition is met', () => {
    const adultProducts = CURATED_CATALOGUE.filter(isIntimate);
    const eligible = { ...adultBase, ageGroup: 'young_adults', age: 25, personality: ['Romantic'] };
    assert.ok(scoreAndRankProducts(adultProducts, { ...eligible, interests: ['Experiences and Activities'] }, noAi).length > 0);
    assert.ok(scoreAndRankProducts(adultProducts, { ...eligible, interests: ['Pets'], romanticIntent: true }, noAi).length > 0);
    assert.ok(scoreAndRankProducts(adultProducts, { ...eligible, interests: ['Pets'], occasion: "Valentine's Day" }, noAi).length > 0);
});

test('relationships other than Boyfriend, Girlfriend, Husband and Wife never receive adult products', () => {
    for (const relationship of ['Partner', 'Partner / Spouse', 'Fiancé / Fiancée', 'Friend', 'Best Friend', 'Brother', 'Colleague', 'Other']) {
        const prefs = {
            ...adultBase,
            gender: 'Other',
            ageGroup: 'young_adults',
            age: 30,
            relationship,
            romanticIntent: true,
            occasion: "Valentine's Day",
        };
        assert.deepEqual(adultIdsFor(prefs), [], relationship);
    }
});

test('invalid, decimal, missing or malformed ages never bypass the adult age gate', () => {
    for (const age of [undefined, null, 0, 20, 20.9, 21.5, '21', '25', NaN, Infinity, -21, true, [], {}]) {
        const prefs = { ...adultBase, ageGroup: 'young_adults', age, romanticIntent: true, occasion: "Valentine's Day" };
        assert.equal(isIntimateRecipientEligible(prefs), false, `age ${String(age)}`);
        assert.deepEqual(adultIdsFor(prefs), [], `age ${String(age)}`);
    }
    // Age groups alone never prove adulthood.
    for (const ageGroup of ['young_adults', 'adults', 'seniors']) {
        const prefs = { ...adultBase, ageGroup, romanticIntent: true };
        assert.deepEqual(adultIdsFor(prefs), [], ageGroup);
    }
});

test('the age relaxation for exact adults in the Teens bucket does not touch the adult threshold of 21', () => {
    for (const age of [18, 19, 20]) {
        assert.equal(isIntimateRecipientEligible({ age, relationship: 'Boyfriend' }), false, `age ${age}`);
        assert.deepEqual(
            adultIdsFor({ ...adultBase, ageGroup: 'teens', age, romanticIntent: true, occasion: "Valentine's Day" }),
            [],
            `age ${age}`
        );
    }
    assert.equal(isIntimateRecipientEligible({ age: 21, relationship: 'Boyfriend' }), true);
});

test('a forged copy of an adult product ID is rejected by the fallback as well', () => {
    const real = CURATED_CATALOGUE.find((item) => item.id === 'curated-durex-lights-off-eye-mask');
    assert.ok(real);
    const forged = { ...real, productUrl: 'https://www.amazon.in/dp/B000FORGED1', merchant: 'Amazon' };
    const prefs = { ...adultBase, ageGroup: 'young_adults', age: 30, interests: ['Cars and Automobiles'], personality: ['Romantic'] };
    const ranked = scoreAndRankProducts([forged], prefs, noAi);
    assert.equal(ranked.length, 0);
    assert.equal(ranked.fallbackCandidates.length, 0, 'an untrusted intimate ID is never a fallback candidate');
});

// ---------- 4. fallback behaviour ----------

const fallbackPrefs = {
    age: 19,
    ageGroup: 'teens',
    gender: 'Male',
    interests: ['Books and Literature'],
    subInterests: [],
    personality: ['Trendy', 'Romantic'],
    relationship: 'Boyfriend',
    occasion: 'Anniversary',
    romanticIntent: false,
    minBudget: 500,
    maxBudget: 5000,
};

test('zero strict-interest matches with adjacent-category products available returns a labelled fallback', () => {
    const pool = [stationery('a'), stationery('b', { price: 2000 }), stationery('c', { price: 3000 })];
    assert.equal(scoreAndRankProducts(pool, fallbackPrefs, noAi).length, 0, 'strict matching returns nothing');

    const result = rankRecommendationsWithFallback(pool, fallbackPrefs, noAi, 6);
    assert.equal(result.fallbackUsed, true);
    assert.equal(result.recommendations.length, 3);

    const [group, ...others] = result.groupedRecommendations;
    assert.equal(others.length, 0);
    assert.equal(group.interest, FALLBACK_GROUP_LABEL);
    assert.equal(group.kind, 'fallback');
    assert.equal(group.count, 3);
    assert.match(group.note, /No verified products matched "Books and Literature"/);
    assert.match(group.note, /not direct matches for your selected interests/);
    assert.match(group.note, /₹500–₹5,000/);

    for (const item of result.recommendations) {
        assert.deepEqual(item.matchedInterests, [], 'never claims an interest match');
        assert.equal(item.scoreBreakdown.interest, 0);
        assert.equal(item.fallbackMatch.kind, 'adjacent-interest');
        assert.equal(item.fallbackMatch.relatedInterest, 'Books and Literature');
        assert.equal(item.fallbackMatch.adjacentCategory, 'Stationery');
        assert.match(item.matchExplanation, /^Not a direct Books and Literature match/);
        assert.doesNotMatch(item.matchExplanation, /^Matches /);
    }
});

test('fallback products are ranked by relationship, occasion, personality and budget fit', () => {
    const strongFit = stationery('strong', { price: 2800 });
    const weakFit = stationery('weak', { price: 2800, occasionTags: [], personalityTags: [], relationshipTags: [], giftingIntentTags: [] });
    const { recommendations } = rankRecommendationsWithFallback([weakFit, strongFit], fallbackPrefs, noAi, 6);
    assert.equal(recommendations[0].id, 'strong');
    for (let i = 1; i < recommendations.length; i += 1) {
        assert.ok(recommendations[i - 1].matchScore >= recommendations[i].matchScore || recommendations[i - 1].fallbackMatch.kind !== recommendations[i].fallbackMatch.kind);
    }
});

test('adjacent-category products are listed before products that only fit the occasion and relationship', () => {
    const adjacent = stationery('adjacent', { price: 2000 });
    const contextOnly = product('context-only', {
        title: 'Anniversary scented candle',
        category: 'Home',
        interests: ['Home Decor'],
        occasionTags: ['Anniversary'],
        personalityTags: ['Romantic'],
        relationshipTags: ['Boyfriend'],
        price: 2000,
    });
    const { recommendations } = rankRecommendationsWithFallback([contextOnly, adjacent], fallbackPrefs, noAi, 6);
    assert.equal(recommendations.length, 2);
    assert.equal(recommendations[0].id, 'adjacent');
    assert.equal(recommendations[0].fallbackMatch.kind, 'adjacent-interest');
    assert.equal(recommendations[1].id, 'context-only');
    assert.equal(recommendations[1].fallbackMatch.kind, 'occasion-relationship');
    assert.match(recommendations[1].matchExplanation, /^Not matched to your selected interests/);
});

test('fallback never returns more than the item cap', () => {
    const pool = Array.from({ length: 20 }, (_, i) => stationery(`many-${i}`, { price: 1000 + i }));
    const { recommendations } = rankRecommendationsWithFallback(pool, fallbackPrefs, noAi, 6);
    assert.equal(recommendations.length, FALLBACK_MAX_ITEMS);
});

test('strict matches are never mixed with fallback products', () => {
    const strict = stationery('strict-book', { interests: ['Books and Literature'], title: 'Anniversary novel' });
    const adjacentOnly = stationery('adjacent-only');
    const { recommendations, fallbackUsed, groupedRecommendations } = rankRecommendationsWithFallback(
        [adjacentOnly, strict],
        fallbackPrefs,
        noAi,
        6
    );
    assert.equal(fallbackUsed, false);
    assert.deepEqual(recommendations.map((item) => item.id), ['strict-book']);
    assert.ok(groupedRecommendations.every((group) => group.kind === undefined));
    assert.ok(recommendations.every((item) => item.fallbackMatch === undefined));
});

test('no suitable verified products at all: empty results, no fallback, existing empty state preserved', () => {
    const empty = rankRecommendationsWithFallback([], fallbackPrefs, noAi, 6);
    assert.equal(empty.fallbackUsed, false);
    assert.equal(empty.recommendations.length, 0);
    assert.equal(empty.groupedRecommendations.length, 1);
    assert.match(empty.groupedRecommendations[0].emptyReason, /No verified products matched "Books and Literature"/);

    // Candidates that fail verification are not rescued by the fallback.
    const unverified = [
        stationery('bad-url', { productUrl: 'https://example.com/product/1' }),
        stationery('http-url', { productUrl: 'http://www.amazon.in/dp/B000GAYQJ0' }),
        stationery('search-page', { productUrl: 'https://www.amazon.in/s' }),
        stationery('no-url', { productUrl: '' }),
        stationery('out-of-stock', { availability: 'out_of_stock' }),
        stationery('no-price', { price: null, priceStatus: 'unavailable' }),
        stationery('over-budget', { price: 5001 }),
    ];
    const result = rankRecommendationsWithFallback(unverified, fallbackPrefs, noAi, 6);
    assert.equal(result.fallbackUsed, false);
    assert.equal(result.recommendations.length, 0);
});

test('a product with no adjacency, no occasion tag and no personality match is never shown as a fallback', () => {
    const unrelated = product('unrelated', {
        title: 'Garden hose',
        category: 'Garden',
        interests: ['Gardening and Nature'],
        relationshipTags: ['Boyfriend'],
    });
    const result = rankRecommendationsWithFallback([unrelated], fallbackPrefs, noAi, 6);
    assert.equal(result.fallbackUsed, false);
    assert.equal(result.recommendations.length, 0);
});

test('budget boundaries: the maximum and minimum are inclusive, one paisa over the maximum is excluded', () => {
    const atMax = stationery('at-max', { price: 5000 });
    const atMin = stationery('at-min', { price: 500 });
    const overMax = stationery('over-max', { price: 5000.01 });
    const belowMin = stationery('below-min', { price: 499 });

    const { recommendations } = rankRecommendationsWithFallback([atMax, atMin, overMax, belowMin], fallbackPrefs, noAi, 6);
    const ids = recommendations.map((item) => item.id);
    assert.ok(ids.includes('at-max'));
    assert.ok(ids.includes('at-min'));
    assert.ok(!ids.includes('over-max'), 'above the maximum budget is never shown');
    // Matches existing strict behaviour: products under the minimum remain allowed, with a lower budget score.
    assert.ok(ids.includes('below-min'));
    const below = recommendations.find((item) => item.id === 'below-min');
    const inRange = recommendations.find((item) => item.id === 'at-min');
    assert.ok(below.scoreBreakdown.budget < inRange.scoreBreakdown.budget);
});

test('fallback respects the age gate: unverified products are withheld from minors, verified ones are checked', () => {
    const unknown = stationery('unknown-age');
    const age21 = stationery('needs-21', { minAge: 21 });
    const age16 = stationery('needs-16', { minAge: 16 });

    const adultTeensBucket = rankRecommendationsWithFallback([unknown, age21, age16], fallbackPrefs, noAi, 6);
    assert.deepEqual(adultTeensBucket.recommendations.map((item) => item.id).sort(), ['needs-16', 'unknown-age']);

    const minor = rankRecommendationsWithFallback([unknown, age21, age16], { ...fallbackPrefs, age: 15 }, noAi, 6);
    assert.deepEqual(minor.recommendations.map((item) => item.id), [], 'age 15: unknown suitability and minAge 16 both excluded');

    const kids = rankRecommendationsWithFallback(
        [unknown],
        { ...fallbackPrefs, ageGroup: 'kids', age: undefined, relationship: 'Other' },
        noAi,
        6
    );
    assert.equal(kids.recommendations.length, 0);
});

test('fallback respects relationship, gender, availability and merchant-link gates', () => {
    const wrongRelationship = stationery('for-mother', { relationshipTags: ['Mother'] });
    const wrongGender = stationery('womens-pendant', { title: "Women's anniversary pendant necklace", genderTags: ['female'], relationshipTags: [] });
    const ok = stationery('ok');
    const { recommendations } = rankRecommendationsWithFallback([wrongRelationship, wrongGender, ok], fallbackPrefs, noAi, 6);
    assert.deepEqual(recommendations.map((item) => item.id), ['ok']);
});

test("Valentine's Day keeps its trusted-romantic requirement: ordinary products are never a fallback", () => {
    const prefs = { ...fallbackPrefs, occasion: "Valentine's Day", age: 25, ageGroup: 'young_adults' };
    const ordinary = [stationery('plain-1'), stationery('plain-2')];
    const ranked = scoreAndRankProducts(ordinary, prefs, noAi);
    assert.equal(ranked.length, 0);
    assert.equal(ranked.fallbackCandidates.length, 0);
    assert.equal(buildInterestFallback(ranked, prefs), null);
});

test('explicit romantic intent keeps its trusted-romantic requirement: ordinary products are never a fallback', () => {
    const prefs = { ...fallbackPrefs, romanticIntent: true };
    const ranked = scoreAndRankProducts([stationery('plain')], prefs, noAi);
    assert.equal(ranked.length, 0);
    assert.equal(buildInterestFallback(ranked, prefs), null);
});

test('buildInterestFallback is inert when strict results exist or no candidates were collected', () => {
    assert.equal(buildInterestFallback([], fallbackPrefs), null);
    assert.equal(buildInterestFallback(undefined, fallbackPrefs), null);
    assert.equal(buildInterestFallback([{ id: 'x' }], fallbackPrefs), null);
});

test('scoreAndRankProducts output is unchanged by fallback collection (enumerable shape and ordering)', () => {
    const pool = [
        stationery('s1', { interests: ['Books and Literature'], title: 'Anniversary novel', price: 900 }),
        stationery('s2', { interests: ['Books and Literature'], title: 'Anniversary poems', price: 1500 }),
        stationery('adj'),
    ];
    const ranked = scoreAndRankProducts(pool, fallbackPrefs, noAi);
    assert.deepEqual(ranked.map((item) => item.id).sort(), ['s1', 's2']);
    assert.equal(Object.keys(ranked).length, ranked.length);
    assert.ok(!JSON.stringify(ranked).includes('fallbackCandidates'));
    for (const item of ranked) assert.equal('fallbackMatch' in item, false);
});

// ---------- 5. real catalogue: every zero-strict case recovers, and nothing unsafe or unverified is shown ----------

const QUIZ_INTERESTS = [
    'Technology and Gadgets', 'Gaming', 'Movies and Entertainment', 'Anime and Pop Culture', 'Cars and Automobiles',
    'Fashion and Accessories', 'Beauty and Skincare', 'Makeup', 'Jewellery', 'Luxury and Lifestyle',
    'Books and Literature', 'Art and Creativity', 'Music and Instruments', 'Photography', 'Stationery',
    'DIY and Crafts', 'Personalised Gifts', 'Fitness and Sports', 'Travel and Adventure', 'Food and Cooking',
    'Coffee and Tea', 'Home Decor', 'Gardening and Nature', 'Pets', 'Experiences and Activities',
];

test('real catalogue: for under-21 boyfriends every fallback result is verified, in budget and non-adult', () => {
    for (const age of [19, 20]) {
        for (const interest of QUIZ_INTERESTS) {
            const prefs = { ...reportedCase, age, ageGroup: age >= 20 ? 'young_adults' : 'teens', interests: [interest] };
            const { recommendations, fallbackUsed } = rankRecommendationsWithFallback(CURATED_CATALOGUE, prefs, noAi, 6);
            assert.ok(!recommendations.some(isIntimate), `${interest} @${age}`);
            for (const item of recommendations) {
                assert.ok(isValidMerchantUrl(item.productUrl), `${item.id} URL`);
                assert.ok(item.price <= prefs.maxBudget, `${item.id} budget`);
                assert.notEqual(item.availability, 'out_of_stock');
                if (fallbackUsed) {
                    assert.deepEqual(item.matchedInterests, []);
                    assert.ok(item.fallbackMatch);
                }
            }
        }
    }
});

test('real catalogue: the fallback groups carry the products it reports', () => {
    const prefs = { ...reportedCase, interests: ['Cars and Automobiles'] };
    const { recommendations, groupedRecommendations, fallbackUsed } = rankRecommendationsWithFallback(CURATED_CATALOGUE, prefs, noAi, 6);
    assert.equal(fallbackUsed, true);
    assert.ok(recommendations.length > 0);
    assert.equal(groupedRecommendations.length, 1);
    assert.deepEqual(groupedRecommendations[0].items.map((i) => i.id), recommendations.map((i) => i.id));
});

// ---------- 6. existing trust requirements ----------

test('existing ranking order for strict matches is unchanged by the new code path', () => {
    const prefs = { ...reportedCase, age: 25, ageGroup: 'young_adults' };
    const withFallbackModule = rankRecommendationsWithFallback(CURATED_CATALOGUE, prefs, noAi, 6).recommendations;
    const strictOnly = scoreAndRankProducts(CURATED_CATALOGUE, prefs, noAi);
    assert.deepEqual(withFallbackModule.map((i) => i.id), strictOnly.map((i) => i.id));
    for (let i = 1; i < strictOnly.length; i += 1) {
        assert.ok(strictOnly[i - 1].matchScore >= strictOnly[i].matchScore);
    }
});