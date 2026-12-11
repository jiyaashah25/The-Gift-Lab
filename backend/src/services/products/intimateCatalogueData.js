/**
 * Reviewed adult-couples products (21+).
 *
 * These products are only ever shown when ALL of the following hold (enforced in
 * matchingEngine.js, not here):
 *   1. The recipient's exact age is a whole number >= 21 (an age group is never proof of age).
 *   2. The relationship is exactly Boyfriend, Girlfriend, Husband or Wife.
 *   3. The product has a matching trusted classification with isIntimate: true in
 *      trustedGiftClassifications.js (same id, merchant, URL and source).
 *
 * The data below is a catalogue record only. A record here is not protected by the exact-age
 * gate until it is also reviewed and registered in trustedGiftClassifications.js with
 * isIntimate: true. tests/intimateCatalogue.test.js fails if any record in this file is missing
 * that classification, so an unregistered product cannot be added unnoticed.
 *
 * Scope note: these are mainstream, giftable, brand-storefront items (couples' games and
 * sensory accessories). Explicit adult toys and anything from unverifiable marketplace sellers
 * are deliberately not included.
 *
 * Every record also carries minAge: 21 and Boyfriend/Girlfriend/Husband/Wife relationship tags,
 * so the existing age and relationship rules reject it independently of the intimate gate.
 *
 * HOW TO ADD ANOTHER PRODUCT
 *   1. Open the live product page on a supported merchant and confirm price, stock and image.
 *   2. Add a record below (copy an existing one). Use priceStatus 'verified' only when you
 *      confirmed the price on the page and set lastVerifiedAt to that date.
 *   3. Add a matching entry to TRUSTED_GIFT_CLASSIFICATIONS with isIntimate: true.
 *   4. Run `npm test`.
 */

const ELIGIBLE_RELATIONSHIPS = ['Boyfriend', 'Girlfriend', 'Husband', 'Wife'];

export const INTIMATE_CATALOGUE = [
    {
        id: 'curated-durex-turn-on-couples-card-game',
        title: 'Durex Playthings Turn On Card Game for Couples',
        description:
            'A 60-card couples game where each card pairs a question with an action, stepping up through three intensity levels: Fun, Flirty and Risqué. Made for date nights and weekends away.',
        category: 'Couples Games & Date Night',
        interests: ['Experiences and Activities'],
        personalityTags: ['Romantic', 'Adventurous'],
        occasionTags: ['Anniversary', "Valentine's Day", 'Birthday', 'Wedding', 'Other'],
        relationshipTags: ELIGIBLE_RELATIONSHIPS,
        giftingIntentTags: ['romantic', 'couple gifts'],
        minAge: 21,
        price: 1874,
        priceStatus: 'verified',
        currency: 'INR',
        imageUrl:
            'https://www.durexindia.com/cdn/shop/files/Turn_On_0ce54ddd-dbe4-474c-97f8-e4b0e787571a.webp?v=1721044428',
        imageType: 'marketplace',
        productUrl: 'https://www.durexindia.com/products/durex-turn-on-card-game',
        merchant: 'Durex India',
        availability: 'in_stock',
        lastVerifiedAt: '2026-12-11',
        source: 'curated-catalogue',
        brand: 'Durex',
    },
    {
        id: 'curated-durex-lights-off-eye-mask',
        title: 'Durex Playthings Lights Off Eye Mask',
        description:
            'A soft blindfold-style eye mask with a secure elastic band, made for partners who want to try sensory play and heighten anticipation on a night in.',
        category: 'Couples Games & Date Night',
        interests: ['Experiences and Activities'],
        personalityTags: ['Romantic', 'Adventurous'],
        occasionTags: ['Anniversary', "Valentine's Day", 'Birthday', 'Wedding', 'Other'],
        relationshipTags: ELIGIBLE_RELATIONSHIPS,
        giftingIntentTags: ['romantic', 'couple gifts'],
        minAge: 21,
        price: 999,
        priceStatus: 'verified',
        currency: 'INR',
        imageUrl:
            'https://www.durexindia.com/cdn/shop/files/1_ac7aa896-c019-43f2-8b37-9847b3704112.webp?v=1690786256',
        imageType: 'marketplace',
        productUrl: 'https://www.durexindia.com/products/durex-lights-off-eye-mask',
        merchant: 'Durex India',
        availability: 'in_stock',
        lastVerifiedAt: '2026-12-11',
        source: 'curated-catalogue',
        brand: 'Durex',
    },
    {
        id: 'curated-durex-positions-of-play-card-game',
        title: 'Durex Playthings Positions of Play Card Game for Couples',
        description:
            'A deck of 52 position cards, one for each week of the year, split into three intensity levels. Durex states it is intended for adults aged 21 and over.',
        category: 'Couples Games & Date Night',
        interests: ['Experiences and Activities'],
        personalityTags: ['Romantic', 'Adventurous'],
        occasionTags: ['Anniversary', "Valentine's Day", 'Birthday', 'Wedding', 'Other'],
        relationshipTags: ELIGIBLE_RELATIONSHIPS,
        giftingIntentTags: ['romantic', 'couple gifts'],
        minAge: 21,
        // Price and stock come from a cached copy of the product page, so they stay indicative and
        // the merchant is asked to confirm availability. No image is stored because none was verified.
        price: 1249,
        priceStatus: 'indicative',
        currency: 'INR',
        productUrl: 'https://www.durexindia.com/products/durex-positions-of-play-card-game',
        merchant: 'Durex India',
        availability: 'check_merchant',
        source: 'curated-catalogue',
        brand: 'Durex',
    },
];