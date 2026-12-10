/**
 * Gift discovery search plan. Each entry is one SerpApi Google Shopping query.
 * `category` must be an approved primary Gift Lab category. `requiredTerms` is a relevance gate:
 * a result is kept only if its title contains at least one of these terms, so unrelated
 * shopping results never reach the catalogue.
 */
export const DISCOVERY_QUERY_PLAN = Object.freeze([
    { category: 'Technology and Gadgets', query: 'wireless earbuds gift India', requiredTerms: ['earbuds', 'earphones', 'headphones'] },
    { category: 'Technology and Gadgets', query: 'smart gadget gift India', requiredTerms: ['smart', 'gadget', 'tracker', 'watch'] },
    { category: 'Gaming', query: 'gaming headset gift India', requiredTerms: ['gaming', 'headset'] },
    { category: 'Gaming', query: 'board game gift India', requiredTerms: ['board game', 'card game', 'game'] },
    { category: 'Fashion and Accessories', query: 'leather wallet gift India', requiredTerms: ['wallet'] },
    { category: 'Fashion and Accessories', query: 'sunglasses gift India', requiredTerms: ['sunglasses', 'shades'] },
    { category: 'Beauty and Skincare', query: 'face serum gift set India', requiredTerms: ['serum', 'skincare', 'moisturiser', 'moisturizer', 'face wash'] },
    { category: 'Beauty and Skincare', query: 'skincare gift set India', requiredTerms: ['skincare', 'gift set'] },
    { category: 'Jewellery', query: 'silver pendant gift India', requiredTerms: ['pendant', 'silver'] },
    { category: 'Jewellery', query: 'cufflinks gift India', requiredTerms: ['cufflink'] },
    { category: 'Books and Literature', query: 'bestseller novel gift India', requiredTerms: ['novel', 'book'] },
    { category: 'Books and Literature', query: 'self help book gift India', requiredTerms: ['book', 'self help'] },
    { category: 'Art and Creativity', query: 'sketchbook gift set India', requiredTerms: ['sketch', 'sketchbook'] },
    { category: 'Art and Creativity', query: 'watercolor paint set gift India', requiredTerms: ['watercolor', 'watercolour', 'paint'] },
    { category: 'Music and Instruments', query: 'ukulele gift India', requiredTerms: ['ukulele'] },
    { category: 'Music and Instruments', query: 'acoustic guitar starter gift India', requiredTerms: ['guitar'] },
    { category: 'Photography', query: 'instant camera gift India', requiredTerms: ['camera'] },
    { category: 'Photography', query: 'camera lens filter gift India', requiredTerms: ['lens', 'filter'] },
    { category: 'Personalised Gifts', query: 'personalised photo frame gift India', requiredTerms: ['frame', 'personalised', 'personalized'] },
    { category: 'Personalised Gifts', query: 'custom name mug gift India', requiredTerms: ['mug'] },
    { category: 'Fitness and Sports', query: 'yoga mat gift India', requiredTerms: ['yoga', 'mat'] },
    { category: 'Fitness and Sports', query: 'skipping rope gift India', requiredTerms: ['skipping', 'jump rope', 'rope'] },
    { category: 'Travel and Adventure', query: 'travel backpack gift India', requiredTerms: ['backpack', 'travel bag'] },
    { category: 'Travel and Adventure', query: 'packing organiser gift India', requiredTerms: ['organiser', 'organizer', 'packing'] },
    { category: 'Food and Cooking', query: 'cookbook gift India', requiredTerms: ['cookbook', 'cook book', 'recipe'] },
    { category: 'Food and Cooking', query: 'kitchen knife gift set India', requiredTerms: ['knife', 'knives'] },
    { category: 'Coffee and Tea', query: 'coffee gift set India', requiredTerms: ['coffee'] },
    { category: 'Coffee and Tea', query: 'tea gift set India', requiredTerms: ['tea'] },
    { category: 'Home Decor', query: 'wall clock gift India', requiredTerms: ['clock'] },
    { category: 'Home Decor', query: 'scented candle gift set India', requiredTerms: ['candle'] },
    { category: 'Gardening and Nature', query: 'indoor plant gift India', requiredTerms: ['plant'] },
    { category: 'Gardening and Nature', query: 'succulent gift India', requiredTerms: ['succulent', 'cactus', 'plant'] },
    { category: 'Pets', query: 'dog toy gift India', requiredTerms: ['dog'] },
    { category: 'Pets', query: 'cat toy gift India', requiredTerms: ['cat'] },
    { category: 'Experiences and Activities', query: 'jigsaw puzzle gift India', requiredTerms: ['puzzle'] },
    { category: 'Experiences and Activities', query: 'outdoor activity gift India', requiredTerms: ['camping', 'picnic', 'outdoor', 'frisbee'] },
]);

export const DISCOVERY_CATEGORIES = Object.freeze([
    ...new Set(DISCOVERY_QUERY_PLAN.map((entry) => entry.category)),
]);