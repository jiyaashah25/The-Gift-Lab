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

test('Valentine: a trusted romantic product outside selected interests is excluded', () => {
    const preferences = { ...reportedValentinePreferences, maxBudget: 5000 };
    const groups = groupsFor(preferences);
    const shown = groups.flatMap((group) => group.items);

    assert.ok(!shown.some((item) => item.id === COUPLE_BANDS));
    assert.equal(groupFor(groups, ROMANTIC_PICKS_LABEL), undefined);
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
    // Policy: sections show ordinary items only when they match that section's interest; empty sections keep a reason.
    for (const interest of ['Fitness and Sports', 'Travel and Adventure']) {
        const group = groupFor(groups, interest);
        assert.ok(group.items.every((item) => item.matchedInterests.includes(interest)));
        if (group.items.length === 0) assert.ok(group.emptyReason);
    }
});

test('Valentine at the reported budget: only the trusted photo album qualifies, and nothing is invented', () => {
    const groups = groupsFor(reportedValentinePreferences);

    const shown = groups.flatMap((group) => group.items.map((item) => item.id));
    // Policy: the reviewed album is shown; other items are ordinary matches of a selected interest only.
    assert.ok(shown.includes(COUPLE_PHOTO_ALBUM));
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

test('Romantic intent on an anniversary does not bypass selected-interest relevance', () => {
    const preferences = {
        ...reportedValentinePreferences,
        occasion: 'Anniversary',
        maxBudget: 5000,
        romanticIntent: true,
    };
    const groups = groupsFor(preferences);
    const shown = groups.flatMap((group) => group.items);

    assert.ok(!shown.some((item) => item.id === COUPLE_BANDS));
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

test('deterministic fallback: Valentine wording keeps interests primary and adds verified romantic extras', async () => {
    const originalApiKey = env.gemini.apiKey;
    env.gemini.apiKey = '';
    clearGeminiCache();

    try {
        const { intelligence, aiStatus } = await interpretGiftPreferences(reportedValentinePreferences);
        assert.equal(aiStatus.provider, 'deterministic-fallback');
        assert.match(intelligence.reasoning, /Focused on Photography, Fitness and Sports, Travel and Adventure/);
        assert.match(intelligence.reasoning, /verified romantic gifts included alongside those interest picks/);
        assert.ok(intelligence.considerations.some((line) =>
            line.includes('verified romantic gifts may also appear alongside these interest picks')
        ));
    } finally {
        env.gemini.apiKey = originalApiKey;
        clearGeminiCache();
    }
});

test('deterministic fallback: ordinary birthday wording keeps selected interests primary', async () => {
    const originalApiKey = env.gemini.apiKey;
    env.gemini.apiKey = '';
    clearGeminiCache();

    try {
        const { intelligence } = await interpretGiftPreferences({
            ...reportedValentinePreferences,
            occasion: 'Birthday',
            interests: ['Books and Literature'],
        });
        assert.match(intelligence.reasoning, /^Focused on Books and Literature/);
        assert.match(intelligence.reasoning, /romantic intent influencing tone rather than overriding interests/);
        assert.ok(intelligence.considerations.some((line) =>
            line.includes('Prioritize selected interests (Books and Literature)')
        ));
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

    // Romantic intent cannot bypass the selected interests.
    assert.ok(!shown.some((item) => item.id === COUPLE_BANDS));

    // No shown product may carry an intimate classification, whether trusted or an untrusted ID reuse.
    for (const item of shown) {
        assert.equal(getIntimateClassificationStatus(item), 'not-intimate', `${item.id} must not be intimate`);
        assert.equal(isTrustedIntimate(item), false, `${item.id} must not be trusted-intimate`);
    }

    // Grouping never admits a product that scoring excluded: every grouped item was in the scored list.
    const scored = new Set(scoreAndRankProducts(CURATED_CATALOGUE, preferences).map((item) => item.id));
    assert.ok(shown.every((item) => scored.has(item.id)));
});