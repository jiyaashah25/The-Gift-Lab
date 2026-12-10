/**
 * Gift discovery search plan. Each entry is one SerpApi Google Shopping query.
 * `category` must be an approved primary Gift Lab category. `requiredTerms` are specific phrases
 * (synonyms are expanded in productRelevance.js). Broad single words are not allowed here.
 */
export const DISCOVERY_QUERY_PLAN = Object.freeze([
    { category: 'Technology and Gadgets', query: 'wireless earbuds gift India', requiredTerms: ['earbuds', 'headphones'] },
    { category: 'Technology and Gadgets', query: 'smart watch gift India', requiredTerms: ['smart watch', 'smartwatch', 'fitness tracker'] },
    { category: 'Gaming', query: 'gaming headset gift India', requiredTerms: ['gaming headset'] },
    { category: 'Gaming', query: 'board game gift India', requiredTerms: ['board game', 'card game'] },
    { category: 'Fashion and Accessories', query: 'leather wallet gift India', requiredTerms: ['leather wallet', 'wallet gift'] },
    { category: 'Fashion and Accessories', query: 'sunglasses gift India', requiredTerms: ['sunglasses'] },
    { category: 'Beauty and Skincare', query: 'face serum gift set India', requiredTerms: ['face serum', 'serum', 'face wash', 'moisturiser', 'moisturizer'] },
    { category: 'Beauty and Skincare', query: 'skincare gift set India', requiredTerms: ['skincare gift set', 'skincare kit'] },
    { category: 'Jewellery', query: 'silver pendant gift India', requiredTerms: ['silver pendant', 'pendant necklace'] },
    { category: 'Jewellery', query: 'cufflinks gift India', requiredTerms: ['cufflinks'] },
    { category: 'Books and Literature', query: 'bestseller novel gift India', requiredTerms: ['novel', 'bestseller'] },
    { category: 'Books and Literature', query: 'self help book gift India', requiredTerms: ['self help book', 'self-help book'] },
    { category: 'Art and Creativity', query: 'sketchbook gift set India', requiredTerms: ['sketchbook'] },
    { category: 'Art and Creativity', query: 'watercolor paint set gift India', requiredTerms: ['watercolor', 'watercolor paint set'] },
    { category: 'Music and Instruments', query: 'ukulele gift India', requiredTerms: ['ukulele'] },
    { category: 'Music and Instruments', query: 'acoustic guitar starter gift India', requiredTerms: ['acoustic guitar'] },
    { category: 'Photography', query: 'instant camera gift India', requiredTerms: ['instant camera', 'instax', 'polaroid'] },
    { category: 'Photography', query: 'camera lens filter gift India', requiredTerms: ['camera lens', 'uv filter', 'lens filter'] },
    { category: 'Personalised Gifts', query: 'personalised photo frame gift India', requiredTerms: ['personalised photo frame', 'personalized photo frame'] },
    { category: 'Personalised Gifts', query: 'custom name mug gift India', requiredTerms: ['custom mug', 'name mug', 'coffee mug'] },
    { category: 'Fitness and Sports', query: 'yoga mat gift India', requiredTerms: ['yoga mat'] },
    { category: 'Fitness and Sports', query: 'skipping rope gift India', requiredTerms: ['skipping rope', 'jump rope'] },
    { category: 'Travel and Adventure', query: 'travel backpack gift India', requiredTerms: ['travel backpack', 'backpack'] },
    { category: 'Travel and Adventure', query: 'packing organiser gift India', requiredTerms: ['packing organiser', 'packing organizer', 'packing cube'] },
    { category: 'Food and Cooking', query: 'cookbook gift India', requiredTerms: ['cookbook', 'recipe book'] },
    { category: 'Food and Cooking', query: 'kitchen knife gift set India', requiredTerms: ['kitchen knife', 'chef knife'] },
    { category: 'Coffee and Tea', query: 'coffee gift set India', requiredTerms: ['coffee gift set', 'coffee beans', 'filter coffee'] },
    { category: 'Coffee and Tea', query: 'tea gift set India', requiredTerms: ['green tea', 'herbal tea', 'masala chai', 'tea gift set'] },
    { category: 'Home Decor', query: 'wall clock gift India', requiredTerms: ['wall clock'] },
    { category: 'Home Decor', query: 'scented candle gift set India', requiredTerms: ['scented candle', 'candle gift set'] },
    { category: 'Gardening and Nature', query: 'indoor plant gift India', requiredTerms: ['indoor plant', 'money plant', 'snake plant', 'peace lily'] },
    { category: 'Gardening and Nature', query: 'succulent gift India', requiredTerms: ['succulent', 'cactus'] },
    { category: 'Pets', query: 'dog toy gift India', requiredTerms: ['dog toy', 'dog chew', 'chew toy for dog'] },
    { category: 'Pets', query: 'cat toy gift India', requiredTerms: ['cat toy', 'cat teaser', 'cat scratcher'] },
    { category: 'Experiences and Activities', query: 'jigsaw puzzle gift India', requiredTerms: ['jigsaw puzzle', 'puzzle'] },
    { category: 'Experiences and Activities', query: 'outdoor activity gift India', requiredTerms: ['camping', 'picnic', 'frisbee'] },
]);

export const DISCOVERY_CATEGORIES = Object.freeze([
    ...new Set(DISCOVERY_QUERY_PLAN.map((entry) => entry.category)),
]);