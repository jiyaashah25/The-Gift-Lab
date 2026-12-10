import { normalizeTitle } from './productRelevance.js';

/**
 * Conservative, evidence-based gifting metadata. Every tag below requires explicit wording in the
 * product's own title or description. Nothing is inferred from the search query, the category alone,
 * a price, or a general sense that a product is a "gift".
 */

const RULES = Object.freeze({
    occasionTags: [
        { tag: 'Birthday', pattern: /\bbirthday\b/i },
        { tag: 'Anniversary', pattern: /\banniversary\b/i },
        { tag: "Valentine's Day", pattern: /\bvalentine'?s?(?: day)?\b/i },
    ],
    // Recipient tags only from an explicit "for <recipient>" phrase.
    relationshipTags: [
        { tag: 'Boyfriend', pattern: /\bfor (?:my )?boyfriend\b/i },
        { tag: 'Girlfriend', pattern: /\bfor (?:my )?girlfriend\b/i },
        { tag: 'Husband', pattern: /\bfor (?:my )?husband\b/i },
        { tag: 'Wife', pattern: /\bfor (?:my )?wife\b/i },
    ],
    genderTags: [
        { tag: 'male', pattern: /\b(?:men'?s|for men|for him|for boys)\b/i },
        { tag: 'female', pattern: /\b(?:women'?s|for women|for her|for girls)\b/i },
    ],
    giftingIntentTags: [
        { tag: 'personalized', pattern: /\b(?:personali[sz]ed|custom(?:i[sz]ed)?|engraved|monogram(?:med)?|name printed)\b/i },
        { tag: 'couple gifts', pattern: /\b(?:couple|his and hers|his & hers|matching pair)\b/i },
        { tag: 'experiences', pattern: /\b(?:experience|workshop|class pass|tickets?)\b/i },
        { tag: 'fun', pattern: /\b(?:board game|puzzle|novelty|playful)\b/i },
    ],
});

function matchingTags(rules, text) {
    return rules.filter(({ pattern }) => pattern.test(text)).map(({ tag }) => tag);
}

/**
 * Returns the evidence-backed metadata to merge into a discovered record.
 * Empty arrays mean "no evidence", which keeps the product catalogued but not forced into recommendations.
 */
export function enrichDiscoveredMetadata({ title, description = '' }) {
    const text = `${normalizeTitle(title)} ${normalizeTitle(description)}`;
    const result = {};
    for (const field of Object.keys(RULES)) {
        result[field] = [...new Set(matchingTags(RULES[field], text))];
    }
    return result;
}