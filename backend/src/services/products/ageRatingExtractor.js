/**
 * Reads an explicit age rating from product listing text (for example "Ages 3+", "ages 6-8",
 * "8 years and up"). Only explicit statements count. Anything unclear returns null, which keeps the
 * product excluded for kids and teens by the age-safety gate. No age is ever guessed.
 */

const MAX_PLAUSIBLE_AGE = 25;

const PATTERNS = [
    /\bages?\s*(\d{1,2})\s*\+/i, // "Ages 3+", "age 14+"
    /\bages?\s*(\d{1,2})\s*(?:-|–|to)\s*\d{1,2}\b/i, // "ages 6-8", "ages 6 to 8" (lower bound)
    /\b(\d{1,2})\s*\+\s*(?:years?|yrs?)\b/i, // "3+ years"
    /\b(\d{1,2})\s*(?:years?|yrs?)\s*(?:and|&)\s*(?:up|above|older)\b/i, // "8 years and up"
    /\b(\d{1,2})\s*(?:years?|yrs?)\s*(?:\+|plus)/i, // "8 years+"
];

export function extractMinAge(text) {
    if (typeof text !== 'string' || text.trim() === '') return null;
    for (const pattern of PATTERNS) {
        const match = text.match(pattern);
        if (!match) continue;
        const age = Number(match[1]);
        if (Number.isInteger(age) && age >= 0 && age <= MAX_PLAUSIBLE_AGE) return age;
    }
    return null;
}

/** Returns the product with minAge filled from its own text, unless a verified minAge is already set. */
export function withInferredMinAge(product) {
    if (Number.isFinite(product.minAge)) return product;
    const minAge = extractMinAge(`${product.title ?? ''} ${product.description ?? ''}`);
    return minAge === null ? product : { ...product, minAge };
}