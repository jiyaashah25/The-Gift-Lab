import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import {
    clearGeminiCache,
    interpretGiftPreferences,
} from '../src/services/gemini/geminiService.js';
import {
    isIntimateRecipientEligible,
    groupRecommendationsByInterest,
    ROMANTIC_PICKS_LABEL,
    scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import {
    getIntimateClassificationStatus,
    isTrustedIntimate,
    isTrustedRomantic,
} from '../src/services/products/trustedGiftClassifications.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';

const COUPLE_PHOTO_ALBUM = 'curated-june-shop-couples-anniversary-photo-book';
const COUPLE_BANDS = 'curated-giva-silver-cupid-arrow-couple-bands';

// The exact scenario reported in Batch 3 manual testing.
const reportedValentinePreferences = {
    ageGroup: 'young_adults',
    age: 20,
    gender: 'Male',
    relationship: 'Boyfriend',
    occasion: "Valentine's Day",
    interests: ['Photography', 'Fitness and Sports', 'Travel and Adventure'],
    personality: ['Traditional'],
    minBudget: 1000,
    maxBudget: 3000,
};

function groupFor(groups, interest) {
    return groups.find((group) => group.interest === interest);
}

function groupsFor(preferences, products = CURATED_CATALOGUE) {
    const ranked = scoreAndRankProducts(products, preferences);
    return groupRecommendationsByInterest(ranked, preferences, 6);
}

test('Valentine: a trusted romantic product outside the selected interests appears in the romantic section', () => {
    const preferences = { ...reportedValentinePreferences, maxBudget: 5000 };
    const groups = groupsFor(preferences);

    const romantic = groupFor(groups, ROMANTIC_PICKS_LABEL);
    assert.ok(romantic, 'a romantic picks section is returned');
    assert.ok(romantic.items.some((item) => item.id === COUPLE_BANDS));
    assert.ok(romantic.items.every(isTrustedRomantic));
});

test('Valentine: interest-matched romantic products stay in their interest section, not duplicated', () => {
    const preferences = { ...reportedValentinePreferences, maxBudget: 5000 };
    const groups = groupsFor(preferences);

    const photography = groupFor(groups, 'Photography');
    assert.ok(photography.items.some((item) => item.id === COUPLE_PHOTO_ALBUM));

    const allIds = groups.flatMap((group) => group.items.map((item) => item.id));
    assert.equal(new Set(allIds).size, allIds.length, 'each product appears in only one section');
});

test('Valentine: interests stay visible as their own sections even when they have no matches', () => {
    const groups = groupsFor(reportedValentinePreferences);

    assert.deepEqual(
        groups.map((group) => group.interest),
        ['Photography', 'Fitness and Sports', 'Travel and Adventure']
    );
    assert.equal(groupFor(groups, 'Fitness and Sports').items.length, 0);
    assert.ok(groupFor(groups, 'Fitness and Sports').emptyReason);
    assert.equal(groupFor(groups, 'Travel and Adventure').items.length, 0);
});

test('Valentine at the reported budget: only the trusted photo album qualifies, and nothing is invented', () => {
    const groups = groupsFor(reportedValentinePreferences);

    const shown = groups.flatMap((group) => group.items.map((item) => item.id));
    assert.deepEqual(shown, [COUPLE_PHOTO_ALBUM]);
    assert.equal(groupFor(groups, ROMANTIC_PICKS_LABEL), undefined);
});

test('Valentine: a romantic-looking product without trusted classification never enters the romantic section', () => {
    const lookalike = {
        ...CURATED_CATALOGUE.find((product) => product.id === COUPLE_BANDS),
        id: 'curated-untrusted-romantic-lookalike',
        title: 'Romantic couple bands for Valentine and anniversary',
        description: 'Romantic couple gift for partners',
        giftingIntentTags: ['romantic', 'couple gifts'],
    };
    assert.equal(isTrustedRomantic(lookalike), false);

    const groups = groupsFor({ ...reportedValentinePreferences, maxBudget: 5000 }, [lookalike]);
    assert.equal(groupFor(groups, ROMANTIC_PICKS_LABEL), undefined);
    assert.ok(groups.every((group) => group.items.length === 0));
});

test('Romantic intent on a non-Valentine occasion also surfaces trusted romantic picks', () => {
    const preferences = {
        ...reportedValentinePreferences,
        occasion: 'Anniversary',
        maxBudget: 5000,
        romanticIntent: true,
    };
    const groups = groupsFor(preferences);

    const romantic = groupFor(groups, ROMANTIC_PICKS_LABEL);
    assert.ok(romantic);
    assert.ok(romantic.items.some((item) => item.id === COUPLE_BANDS));
});

test('ordinary partner birthday stays interest-led: no romantic section and every item matches a selected interest', () => {
    const preferences = {
        ...reportedValentinePreferences,
        occasion: 'Birthday',
        interests: ['Books and Literature'],
        maxBudget: 5000,
        romanticIntent: false,
    };
    const groups = groupsFor(preferences);

    assert.equal(groupFor(groups, ROMANTIC_PICKS_LABEL), undefined);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].interest, 'Books and Literature');
    assert.ok(groups[0].items.length > 0);
    assert.ok(groups[0].items.every((item) => item.matchedInterests.includes('Books and Literature')));
    assert.ok(!groups.some((group) => group.items.some((item) => item.id === COUPLE_BANDS)));
});

test('ordinary partner birthday does not pull in romantic products even when they fit the budget', () => {
    const preferences = {
        ...reportedValentinePreferences,
        occasion: 'Birthday',
        interests: ['Fitness and Sports'],
        maxBudget: 5000,
    };
    const shown = groupsFor(preferences).flatMap((group) => group.items.map((item) => item.id));
    assert.ok(!shown.includes(COUPLE_BANDS));
    assert.ok(!shown.includes(COUPLE_PHOTO_ALBUM));
});

test('deterministic fallback: Valentine wording no longer claims results are strictly interest-restricted', async () => {
    const originalApiKey = env.gemini.apiKey;
    env.gemini.apiKey = '';
    clearGeminiCache();

    try {
        const { intelligence, aiStatus } = await interpretGiftPreferences(reportedValentinePreferences);
        assert.equal(aiStatus.provider, 'deterministic-fallback');
        assert.equal(intelligence.reasoning.includes('Focused strictly'), false);
        assert.match(intelligence.reasoning, /trusted romantic gifts/);
        assert.equal(
            intelligence.considerations.some((line) => line.includes('Strictly prioritize')),
            false
        );
    } finally {
        env.gemini.apiKey = originalApiKey;
        clearGeminiCache();
    }
});

test('deterministic fallback: ordinary birthday wording is unchanged', async () => {
    const originalApiKey = env.gemini.apiKey;
    env.gemini.apiKey = '';
    clearGeminiCache();

    try {
        const { intelligence } = await interpretGiftPreferences({
            ...reportedValentinePreferences,
            occasion: 'Birthday',
            interests: ['Books and Literature'],
        });
        assert.match(intelligence.reasoning, /^Focused strictly on Books and Literature/);
        assert.ok(
            intelligence.considerations.some((line) => line.startsWith('Strictly prioritize selected interests'))
        );
    } finally {
        env.gemini.apiKey = originalApiKey;
        clearGeminiCache();
    }
});

test('20-year-old Boyfriend on Valentine\'s Day: romantic picks are allowed, but no intimate product reaches any group', () => {
    const preferences = { ...reportedValentinePreferences, age: 20, maxBudget: 5000 };

    // Existing intimate eligibility: exact integer age >= 21 AND an exactly permitted relationship.
    // A 20-year-old Boyfriend is therefore not eligible for intimate products.
    assert.equal(isIntimateRecipientEligible(preferences), false);

    const groups = groupsFor(preferences);
    const shown = groups.flatMap((group) => group.items);

    // Romantic picks still work for this recipient.
    const romantic = groupFor(groups, ROMANTIC_PICKS_LABEL);
    assert.ok(romantic && romantic.items.some((item) => item.id === COUPLE_BANDS));

    // No shown product may carry an intimate classification, whether trusted or an untrusted ID reuse.
    for (const item of shown) {
        assert.equal(getIntimateClassificationStatus(item), 'not-intimate', `${item.id} must not be intimate`);
        assert.equal(isTrustedIntimate(item), false, `${item.id} must not be trusted-intimate`);
    }

    // Grouping never admits a product that scoring excluded: every grouped item was in the scored list.
    const scored = new Set(scoreAndRankProducts(CURATED_CATALOGUE, preferences).map((item) => item.id));
    assert.ok(shown.every((item) => scored.has(item.id)));
});
