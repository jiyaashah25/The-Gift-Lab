/**
 * Category-aware relevance rules for discovered products.
 * A query term must match as a whole phrase, optionally through a listed synonym. Broad single words
 * (for example "game", "plant", "tea", "dog") are not allowed as proof of relevance on their own.
 */

// Common Indian product naming and spelling variants. Keys are canonical phrases used in the query plan.
const SYNONYMS = Object.freeze({
    'earbuds': ['earbud', 'earphones', 'earphone', 'tws', 'neckband'],
    'headphones': ['headphone', 'headset'],
    'watercolor': ['watercolour', 'water colour', 'water color'],
    'organiser': ['organizer', 'pouch', 'packing cube'],
    'cookbook': ['cook book', 'recipe book'],
    'coffee mug': ['mug', 'coffee cup'],
    'sunglasses': ['sunglass', 'shades', 'goggles'],
    'wall clock': ['clock'],
    'scented candle': ['candle', 'candles', 'aroma candle'],
    'succulent': ['cactus', 'succulents'],
    'indoor plant': ['money plant', 'snake plant', 'peace lily', 'plant'],
    'backpack': ['rucksack', 'travel bag', 'duffel'],
    'yoga mat': ['exercise mat', 'yoga mats'],
    'skipping rope': ['jump rope', 'skipping rope'],
    'puzzle': ['jigsaw', 'jigsaw puzzle'],
    'camera': ['instax', 'instant camera', 'polaroid'],
});

// Single words that are too broad to prove relevance on their own. Query plans must use phrases instead.
export const BROAD_SINGLE_WORDS = Object.freeze(new Set([
    'game', 'games', 'plant', 'plants', 'tea', 'dog', 'cat', 'book', 'gift', 'set', 'frame', 'mat', 'rope',
    'clock', 'candle', 'camera', 'mug', 'guitar', 'knife', 'wallet', 'watch', 'bag',
]));

// Never gift-relevant, second-hand, counterfeit or unrelated listings.
const GLOBAL_BLOCKED_PATTERN = /\b(used|refurbished|refurb|pre[- ]?owned|second[- ]?hand|open box|replica|counterfeit|fake|dummy|imitation|spare parts?|replacement (?:part|battery|glass)|only (?:cover|case|strap|battery)|sticker sheet)\b/i;

// Category-specific unrelated products that match a broad query phrase.
const CATEGORY_NEGATIVE_PATTERNS = Object.freeze({
    Photography: /\b(cctv|dash ?cam|security camera|webcam|phone camera module|camera case only)\b/i,
    'Technology and Gadgets': /\b(charger cable only|screen protector|tempered glass)\b/i,
    Gaming: /\b(controller skin|thumb grip|gaming chair)\b/i,
    Pets: /\b(pet food|dog food|cat food|litter|flea|shampoo)\b/i,
    'Coffee and Tea': /\b(coffee machine|espresso machine|tea maker|teapot warmer|kettle)\b/i,
    'Gardening and Nature': /\b(fertili[sz]er|pesticide|soil|seeds? packet|garden hose|tool)\b/i,
    'Fitness and Sports': /\b(supplement|protein powder|whey|creatine)\b/i,
});

function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function phrasePattern(phrase) {
    const words = phrase.trim().toLowerCase().split(/\s+/).map(escapeRegex);
    return new RegExp(`(^|[^a-z0-9])${words.join('[\\s-]*')}(?=$|[^a-z0-9])`, 'i');
}

export function normalizeTitle(title) {
    return String(title || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
}

/** Returns the set of accepted phrasings for a query term (the term plus its listed synonyms). */
export function expandTerm(term) {
    const key = term.toLowerCase();
    return [key, ...(SYNONYMS[key] || [])];
}

/**
 * Evaluates whether a title is relevant to a discovery query entry.
 * Returns { relevant: true } or { relevant: false, reason }.
 */
export function evaluateRelevance(title, queryEntry) {
    const text = normalizeTitle(title);
    if (!text) return { relevant: false, reason: 'missing-title' };
    if (GLOBAL_BLOCKED_PATTERN.test(text)) return { relevant: false, reason: 'second-hand-or-blocked' };

    const negative = CATEGORY_NEGATIVE_PATTERNS[queryEntry.category];
    if (negative && negative.test(text)) return { relevant: false, reason: 'category-unrelated' };

    const matched = queryEntry.requiredTerms.some((term) =>
        expandTerm(term).some((phrase) => phrasePattern(phrase).test(text))
    );
    if (!matched) return { relevant: false, reason: 'irrelevant-to-query' };

    return { relevant: true };
}