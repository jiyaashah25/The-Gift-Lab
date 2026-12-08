import {
  computeAiKeywordRelevance,
  matchProductToSingleInterest,
} from '../matching/matchingEngine.js';

const CACHE_TTL_MS = 15 * 60 * 1000;
const STORE_TIMEOUT_MS = 5000;

export const SHOPIFY_STORES = [
  {
    merchant: 'Chumbak',
    baseUrl: 'https://www.chumbak.com',
    feedPath: '/products.json?limit=100',
    defaultPersonalityTags: ['Artistic', 'Creative', 'Playful', 'Homebody', 'Trendy'],
    defaultOccasionTags: ['Birthday', 'Housewarming', 'Friendship Day', 'Festivals', 'Anniversary', 'Other'],
    defaultRelationshipTags: ['Best Friend', 'Close Friend', 'Friend', 'Sister', 'Girlfriend', 'Mother', 'Wife', 'Colleague'],
  },
  {
    merchant: 'GIVA',
    baseUrl: 'https://www.giva.co',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Jewellery', 'Fashion and Accessories', 'Luxury and Lifestyle'],
    fallbackCategory: 'Jewellery & Accessories',
    defaultGenderWhenUnspecified: 'female',
    defaultPersonalityTags: ['Stylish', 'Romantic', 'Sentimental', 'Luxury-loving', 'Minimalist'],
    defaultOccasionTags: ['Birthday', 'Anniversary', "Valentine's Day", 'Festivals', 'Wedding', 'Other'],
    defaultRelationshipTags: ['Girlfriend', 'Wife', 'Partner', 'Sister', 'Mother', 'Best Friend'],
  },
  {
    merchant: 'boAt',
    baseUrl: 'https://www.boat-lifestyle.com',
    feedPath: '/products.json?limit=100',
    excludeTitlePattern: /\b(usb cable|type[- ]?c cable|charging cable|car charger|wall charger|power ?adapter)\b/i,
    defaultPersonalityTags: ['Techie', 'Trendy', 'Practical', 'Music lover', 'Fitness enthusiast'],
    defaultOccasionTags: ['Birthday', 'Graduation', 'Friendship Day', 'Festivals', 'Anniversary', 'Other'],
    defaultRelationshipTags: ['Brother', 'Sister', 'Best Friend', 'Close Friend', 'Colleague', 'Son', 'Daughter'],
  },
  {
    merchant: 'Crossword',
    baseUrl: 'https://www.crossword.in',
    feedPath: '/products.json?limit=100',
    defaultPersonalityTags: ['Intellectual', 'Bookworm', 'Calm', 'Curious', 'Introverted'],
    defaultOccasionTags: ['Birthday', 'Graduation', 'Friendship Day', 'Festivals', 'Other'],
    defaultRelationshipTags: ['Friend', 'Best Friend', 'Classmate', 'Brother', 'Sister', 'Father', 'Mother', 'Mentor', 'Teacher'],
  },
  {
    merchant: 'Ugaoo',
    baseUrl: 'https://www.ugaoo.com',
    feedPath: '/collections/plants/products.json?limit=100',
    fallbackInterests: ['Gardening and Nature', 'Home Decor'],
    fallbackCategory: 'Gardening & Plants',
    defaultPersonalityTags: ['Calm', 'Eco-conscious', 'Homebody', 'Nature lover', 'Practical'],
    defaultOccasionTags: ['Birthday', 'Housewarming', 'Anniversary', 'Friendship Day', 'Festivals', 'Other'],
    defaultRelationshipTags: ['Mother', 'Father', 'Grandmother', 'Grandfather', 'Aunt', 'Uncle', 'Colleague', 'Friend', 'Teacher'],
  },
  {
    merchant: 'Heads Up For Tails',
    baseUrl: 'https://headsupfortails.com',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Pets'],
    fallbackCategory: 'Pet Care',
    defaultPersonalityTags: ['Caring', 'Playful', 'Warm', 'Practical'],
    defaultOccasionTags: ['Birthday', 'Friendship Day', 'Housewarming', 'Other'],
    defaultRelationshipTags: ['Friend', 'Best Friend', 'Close Friend', 'Sister', 'Brother', 'Partner', 'Colleague'],
  },
  {
    merchant: 'Vahdam',
    baseUrl: 'https://www.vahdam.in',
    feedPath: '/products.json?limit=100',
    defaultPersonalityTags: ['Foodie', 'Calm', 'Eco-conscious', 'Luxury-loving', 'Traditional'],
    defaultOccasionTags: ['Birthday', 'Anniversary', 'Festivals', 'Housewarming', 'Other'],
    defaultRelationshipTags: ['Mother', 'Father', 'Grandmother', 'Grandfather', 'Boss', 'Mentor', 'Teacher', 'Colleague'],
  },
  {
    merchant: 'Blue Tokai',
    baseUrl: 'https://www.bluetokaicoffee.com',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Coffee and Tea', 'Food and Cooking'],
    fallbackCategory: 'Coffee & Tea',
    defaultPersonalityTags: ['Foodie', 'Calm', 'Practical', 'Homebody'],
    defaultOccasionTags: ['Birthday', 'Housewarming', 'Festivals', 'Anniversary', 'Other'],
    defaultRelationshipTags: ['Friend', 'Best Friend', 'Colleague', 'Father', 'Mother', 'Boss', 'Brother', 'Sister'],
  },
  {
    merchant: 'Sleepy Owl',
    baseUrl: 'https://sleepyowl.co',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Coffee and Tea', 'Food and Cooking'],
    fallbackCategory: 'Coffee & Tea',
    defaultPersonalityTags: ['Foodie', 'Trendy', 'Practical', 'Homebody'],
    defaultOccasionTags: ['Birthday', 'Housewarming', 'Friendship Day', 'Festivals', 'Other'],
    defaultRelationshipTags: ['Friend', 'Best Friend', 'Close Friend', 'Colleague', 'Brother', 'Sister'],
  },
  {
    merchant: 'Snitch',
    baseUrl: 'https://www.snitch.co.in',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Fashion and Accessories'],
    fallbackCategory: 'Fashion & Accessories',
    defaultPersonalityTags: ['Stylish', 'Trendy', 'Minimalist', 'Romantic'],
    defaultOccasionTags: ['Birthday', 'Anniversary', "Valentine's Day", 'Festivals', 'Graduation', 'Friendship Day', 'Other'],
    defaultRelationshipTags: ['Boyfriend', 'Husband', 'Partner', 'Brother', 'Best Friend', 'Close Friend', 'Friend'],
  },
  {
    merchant: 'Mokobara',
    baseUrl: 'https://mokobara.com',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Travel and Adventure', 'Fashion and Accessories'],
    fallbackCategory: 'Travel & Bags',
    defaultPersonalityTags: ['Stylish', 'Practical', 'Minimalist', 'Trendy'],
    defaultOccasionTags: ['Birthday', 'Graduation', 'Anniversary', "Valentine's Day", 'Festivals', 'Other'],
    defaultRelationshipTags: ['Friend', 'Best Friend', 'Brother', 'Sister', 'Boyfriend', 'Girlfriend', 'Husband', 'Wife', 'Partner', 'Colleague'],
  },
  {
    merchant: 'Bombay Shaving Company',
    baseUrl: 'https://bombayshavingcompany.com',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Beauty and Skincare'],
    fallbackCategory: 'Grooming & Skincare',
    defaultPersonalityTags: ['Practical', 'Stylish', 'Minimalist'],
    defaultOccasionTags: ['Birthday', 'Anniversary', "Valentine's Day", 'Festivals', 'Other'],
    defaultRelationshipTags: ['Boyfriend', 'Husband', 'Partner', 'Brother', 'Father', 'Best Friend', 'Friend', 'Colleague'],
  },
  {
    merchant: 'Mamaearth',
    baseUrl: 'https://www.mamaearth.in',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Beauty and Skincare'],
    fallbackCategory: 'Beauty & Skincare',
    defaultPersonalityTags: ['Eco-conscious', 'Caring', 'Practical', 'Calm'],
    defaultOccasionTags: ['Birthday', 'Festivals', 'Anniversary', 'Housewarming', 'Other'],
    defaultRelationshipTags: ['Mother', 'Sister', 'Girlfriend', 'Wife', 'Best Friend', 'Friend', 'Colleague'],
  },
  {
    merchant: 'Boldfit',
    baseUrl: 'https://www.boldfit.com',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Fitness and Sports'],
    fallbackCategory: 'Fitness & Sports',
    excludeTitlePattern: /\b(camisole|crop top|leggings|shorts|skorts?|tights|sports bra|bras?|joggers|pants|track ?pants|t-?shirt|tee|tops?|tank|jacket|sweatshirt|jersey|innerwear|briefs|socks|vest|whey|creatine|bcaa|multivitamin|supplement|capsules|tablets|pre-?workout|protein powder)\b/i, defaultPersonalityTags: ['Fitness enthusiast', 'Sporty', 'Practical', 'Competitive'],
    defaultOccasionTags: ['Birthday', 'Festivals', 'Graduation', 'Anniversary', 'Other'],
    defaultRelationshipTags: ['Brother', 'Sister', 'Boyfriend', 'Girlfriend', 'Husband', 'Wife', 'Best Friend', 'Close Friend', 'Friend', 'Colleague'],
  },
  {
    merchant: 'Noise',
    baseUrl: 'https://www.gonoise.com',
    feedPath: '/products.json?limit=100',
    fallbackInterests: ['Technology and Gadgets'],
    fallbackCategory: 'Tech & Wearables',
    excludeTitlePattern: /\b(straps?|screen (protector|guard)|tempered glass|jr|junior)\b/i, defaultPersonalityTags: ['Tech-savvy', 'Trendy', 'Practical', 'Fitness enthusiast', 'Music lover'],
    defaultOccasionTags: ['Birthday', 'Graduation', 'Friendship Day', 'Festivals', 'Anniversary', 'Other'],
    defaultRelationshipTags: ['Brother', 'Sister', 'Boyfriend', 'Girlfriend', 'Best Friend', 'Close Friend', 'Colleague', 'Son', 'Daughter'],
  },
  {
    merchant: 'Ant Esports',
    baseUrl: 'https://www.antesports.com',
    feedPath: '/products.json?limit=100',
    defaultPersonalityTags: ['Gamer', 'Tech-savvy', 'Competitive', 'Playful'],
    defaultOccasionTags: ['Birthday', 'Graduation', 'Friendship Day', 'Festivals', 'Other'],
    defaultRelationshipTags: ['Brother', 'Boyfriend', 'Best Friend', 'Close Friend', 'Friend', 'Son', 'Colleague'],
  },
];

const KEYWORD_RULES = [
  {
    pattern: /\b(dog|cat|pet|puppy|kitten|catnip|collar|leash|harness|treats|carrier)\b/i,
    interests: ['Pets'],
    category: 'Pet Care',
  },
  {
    pattern: /\b(plant|planter|lily|palm|fern|jade|succulent|bonsai|watering can|grow bag|anthurium)\b/i,
    interests: ['Gardening and Nature', 'Home Decor'],
    category: 'Gardening & Plants',
  },
  {
    pattern: /\b(ring|earring|bracelet|pendant|necklace|anklet|chain|mangalsutra|solitaire)\b/i,
    interests: ['Jewellery', 'Fashion and Accessories', 'Luxury and Lifestyle'],
    category: 'Jewellery & Accessories',
  },
  {
    pattern: /\b(tea|chai|matcha|infusion|loose[- ]leaf|kettle|coffee|espresso|mug|tumbler)\b/i,
    interests: ['Coffee and Tea', 'Food and Cooking'],
    category: 'Coffee & Tea',
  },
  {
    pattern: /\b(smartwatch)\b/i,
    interests: ['Technology and Gadgets', 'Fitness and Sports', 'Fashion and Accessories'],
    category: 'Tech & Wearables',
  },
  {
    pattern: /\b(headphone|rockerz|earbud|airdopes|earphone|neckband|speaker|stone|audio)\b/i,
    interests: ['Music and Instruments', 'Technology and Gadgets'],
    category: 'Audio & Tech',
  },
  {
    pattern: /\b(power bank|charger|mouse|keyboard|cable|projector|adapter)\b/i,
    interests: ['Technology and Gadgets', 'Travel and Adventure'],
    category: 'Tech & Accessories',
  },
  {
    pattern: /\b(book|novel|paperback|hardcover|crossword|thriller|author|edition|manga)\b/i,
    interests: ['Books and Literature', 'Books'],
    category: 'Books & Literature',
  },
  {
    pattern: /\b(doll|lego|puzzle|playset|board game|monopoly)\b/i,
    interests: ['Experiences and Activities', 'Art and Creativity'],
    category: 'Toys & Games',
  },
  {
    pattern: /\b(watch|wristwatch|bag|tote|backpack|handbag|sling|wallet|hoodie|shirt|dress|scarf|kurta)\b/i,
    interests: ['Fashion and Accessories'],
    category: 'Fashion & Accessories',
  },
  {
    pattern: /\b(perfume|parfum|fragrance|eau de|serum|skincare|cream|lipstick|makeup|cleanser|mist)\b/i,
    interests: ['Beauty and Skincare', 'Makeup'],
    category: 'Beauty & Skincare',
  },
  {
    pattern: /\b(cushion|lamp|candle|vase|decor|frame|bedsheet|dinnerware|tableware|mug set)\b/i,
    interests: ['Home Decor'],
    category: 'Home Decor',
  },
  {
    pattern: /\b(gaming|gamer|joystick|gamepad|console controller|mechanical keyboard)\b/i,
    interests: ['Gaming', 'Technology and Gadgets'],
    category: 'Gaming',
  },
  {
    pattern: /\b(yoga|dumbbell|kettlebell|resistance band|skipping rope|foam roller|gym|workout|badminton|racquet|cricket bat)\b/i,
    interests: ['Fitness and Sports'],
    category: 'Fitness & Sports',
  },
  {
    pattern: /\b(camera|tripod|ring light|instax|polaroid|gimbal)\b/i,
    interests: ['Photography', 'Technology and Gadgets'],
    category: 'Photography',
  },
  {
    pattern: /\b(notebook|journal|diary|planner|fountain pen|gel pen|ballpoint|sketchbook|stationery|highlighter)\b/i,
    interests: ['Stationery'],
    category: 'Books & Stationery',
  },
  {
    pattern: /\b(anime|manga|naruto|one piece|funko|figurine|action figure|collectible)\b/i,
    interests: ['Anime and Pop Culture'],
    category: 'Anime & Pop Culture',
  },
];

let cacheState = {
  fetchedAt: 0,
  products: [],
  storeStatuses: [],
};
let inflightRefresh = null;

export function clearShopifyCache() {
  cacheState = { fetchedAt: 0, products: [], storeStatuses: [] };
  inflightRefresh = null;
}

function stripHtml(html) {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyProduct(raw, storeConfig) {
  const title = String(raw?.title || '').trim();
  if (!title || /^buy\s+\d+\s*@/i.test(title) || /\bgift card\b/i.test(title)) {
    return null;
  }

  const tagsText = Array.isArray(raw?.tags) ? raw.tags.join(' ') : String(raw?.tags || '');
  const signalText = `${title} ${raw?.product_type || ''} ${tagsText}`;

  const matchedInterests = new Set();
  let matchedCategory = null;

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(signalText)) {
      rule.interests.forEach((interest) => matchedInterests.add(interest));
      if (!matchedCategory) matchedCategory = rule.category;
    }
  }

  if (/\btravel\b/i.test(signalText) || /\bcarrier\b/i.test(signalText)) {
    matchedInterests.add('Travel and Adventure');
  }
  if (/\bgift\b/i.test(signalText) && matchedInterests.has('Coffee and Tea')) {
    matchedInterests.add('Home Decor');
  }

  if (matchedInterests.size === 0) {
    if (storeConfig.fallbackInterests?.length) {
      storeConfig.fallbackInterests.forEach((i) => matchedInterests.add(i));
      matchedCategory = storeConfig.fallbackCategory || 'Gift';
    } else {
      return null;
    }
  }

  return {
    interests: [...matchedInterests],
    category: matchedCategory || 'Gift',
  };
}

const MALE_RELATIONSHIP_TAGS = new Set([
  'Boyfriend',
  'Husband',
  'Brother',
  'Father',
  'Son',
  'Uncle',
  'Grandfather',
  'Nephew',
  'Male Friend',
  'Male Cousin',
]);

const FEMALE_RELATIONSHIP_TAGS = new Set([
  'Girlfriend',
  'Wife',
  'Sister',
  'Mother',
  'Daughter',
  'Aunt',
  'Grandmother',
  'Niece',
  'Female Friend',
  'Female Cousin',
]);

const ROMANTIC_RELATIONSHIP_TAGS = new Set([
  'Boyfriend',
  'Girlfriend',
  'Husband',
  'Wife',
  'Partner',
  'Partner / Spouse',
  'Fiancé / Fiancée',
]);

const FEMALE_PRODUCT_NOUN_REGEX =
  /\b(?:mangalsutras?|anklets?|payals?|necklaces?|chokers?|earrings?|jhumkas?|stud earrings?|drop earrings?|hoop earrings?|bangles?|toe[- ]rings?|nose[- ]pins?|nose[- ]rings?|maang[- ]?tikkas?|kamarbandhs?|haath[- ]?phools?|pendants?|lockets?|lipsticks?|lip[- ]?gloss(?:es)?|kajals?|mascaras?|eyeliners?|eyeshadows?|blush(?:es)?|nail[- ]?polish(?:es)?|handbags?|clutches?|potlis?|sling bags?|heels?|stilettos?|sarees?|kurtis?|lehengas?|dupattas?|salwar)\b/i;

const UTILITARIAN_TITLE_REGEX =
  /\b(?:power ?bank|powerbank|charger|charging cable|usb cable|data cable|adapter|earphones?|neckband|airdopes|earbuds?|mouse|mouse ?pad|keyboard|webcam|weighing scale|shaker|resistance band|skipping rope|dumbbells?|trimmer refill|blade refill|face wash|cleanser|shampoo|conditioner)\b/i;

const GIFT_SET_OVERRIDE_REGEX = /\b(?:gift ?box|gift ?set|hamper|combo|luxury|signature)\b/i;

const ROMANTIC_GIFT_CUE_REGEX =
  /\b(?:perfume|parfum|fragrance|eau de|cologne|grooming kit|gift ?set|gift ?box|hamper|watch|wristwatch|chronograph|smartwatch|bracelet|ring|chain|pendant|necklace|anklet|earring|candle|lamp|projector|instant camera|instax|polaroid|photo frame|mug set|tea set|couple)\b/i;

function inferGenderTags(raw, storeConfig = null) {
  const rawTags = Array.isArray(raw?.tags) ? raw.tags.join(' ') : String(raw?.tags || '');
  const signalText = `${raw?.title || ''} ${raw?.handle || ''} ${raw?.product_type || ''} ${rawTags}`.toLowerCase();

  if (/\b(?:unisex|gender[- ]neutral|all genders|for all|couple(?:s)?|his & her|his and her)\b/.test(signalText)) {
    return ['unisex'];
  }

  const femaleWord = /\b(?:women(?:'s)?|womens|woman(?:'s)?|ladies|female|girls|girl(?:'s)?|for her|bride|bridal|girlfriend|wife|maternity)\b/.test(signalText);
  const maleSpecific = /\b(?:men(?:'s)?|mens|man(?:'s)?|male|boys|boy(?:'s)?|for him|gentlemen|groom|boyfriend|husband|beard|moustache|shaving|razor|aftershave)\b/.test(signalText);
  const femaleSpecific = femaleWord || (!maleSpecific && FEMALE_PRODUCT_NOUN_REGEX.test(signalText));

  if (femaleSpecific && !maleSpecific) return ['female'];
  if (maleSpecific && !femaleSpecific) return ['male'];
  if (storeConfig?.defaultGenderWhenUnspecified) {
    return [storeConfig.defaultGenderWhenUnspecified];
  }
  return [];
}

function deriveShopifyGiftTags(raw, storeConfig, genderTags) {
  const titleText = String(raw?.title || '');
  const isUtilitarian =
    UTILITARIAN_TITLE_REGEX.test(titleText) && !GIFT_SET_OVERRIDE_REGEX.test(titleText);
  const isRomanticCue = !isUtilitarian && ROMANTIC_GIFT_CUE_REGEX.test(titleText);

  let relationshipTags = [...(storeConfig.defaultRelationshipTags || [])];
  if (genderTags.includes('male') && !genderTags.includes('unisex')) {
    relationshipTags = relationshipTags.filter((tag) => !FEMALE_RELATIONSHIP_TAGS.has(tag));
    for (const tag of ['Boyfriend', 'Husband', 'Partner']) {
      if (!relationshipTags.includes(tag)) relationshipTags.push(tag);
    }
  } else if (genderTags.includes('female') && !genderTags.includes('unisex')) {
    relationshipTags = relationshipTags.filter((tag) => !MALE_RELATIONSHIP_TAGS.has(tag));
  }

  if (isUtilitarian) {
    relationshipTags = relationshipTags.filter((tag) => !ROMANTIC_RELATIONSHIP_TAGS.has(tag));
  }

  let personalityTags = [...(storeConfig.defaultPersonalityTags || [])];
  let occasionTags = [...(storeConfig.defaultOccasionTags || [])];

  if (isRomanticCue) {
    if (!genderTags.includes('female') || genderTags.includes('unisex')) {
      for (const tag of ['Boyfriend', 'Husband', 'Partner']) {
        if (!relationshipTags.includes(tag)) relationshipTags.push(tag);
      }
    }
    if (!genderTags.includes('male') || genderTags.includes('unisex')) {
      for (const tag of ['Girlfriend', 'Wife', 'Partner']) {
        if (!relationshipTags.includes(tag)) relationshipTags.push(tag);
      }
    }
    for (const trait of ['Romantic', 'Sentimental']) {
      if (!personalityTags.includes(trait)) personalityTags.push(trait);
    }
    for (const occ of ['Anniversary', "Valentine's Day"]) {
      if (!occasionTags.includes(occ)) occasionTags.push(occ);
    }
  } else if (isUtilitarian) {
    personalityTags = personalityTags.filter((trait) => trait !== 'Romantic');
    occasionTags = occasionTags.filter((occ) => occ !== 'Anniversary' && occ !== "Valentine's Day");
  }

  return {
    personalityTags,
    occasionTags,
    relationshipTags,
  };
}

export function mapShopifyProductToGift(raw, storeConfig, nowIso = new Date().toISOString().slice(0, 10)) {
  if (!raw || !raw.title || !raw.handle) return null;

  // Per-store opt-out for listings that are poor gifts (apparel needing a size, supplements, spare straps)
  if (storeConfig.excludeTitlePattern && storeConfig.excludeTitlePattern.test(String(raw.title))) return null;

  const variants = Array.isArray(raw.variants) ? raw.variants : [];
  const pricedVariants = variants.filter((v) => Number(v?.price) > 0);
  if (pricedVariants.length === 0) return null;

  const inStockVariants = pricedVariants.filter((v) => v?.available !== false);
  const chosenVariant = inStockVariants[0] || pricedVariants[0];
  const hasExplicitOutOfStock =
    pricedVariants.every((v) => v?.available === false);
  if (hasExplicitOutOfStock) return null;

  const price = Number(chosenVariant.price);
  if (!Number.isFinite(price) || price <= 0) return null;

  const rawImageUrls = (Array.isArray(raw.images) ? raw.images : [])
    .map((img) =>
      typeof img?.src === 'string' ? img.src.trim().replace(/^http:\/\//i, 'https://') : ''
    )
    .filter(Boolean);
  const images = [...new Set(rawImageUrls)].slice(0, 6);
  if (images.length === 0) return null;

  const imageUrl = images[0];
  const secondaryImageUrl = images[1] || null;

  const compareAt = Number(chosenVariant.compare_at_price);
  const hasDiscount = Number.isFinite(compareAt) && compareAt > price;
  const compareAtPrice = hasDiscount ? Math.round(compareAt) : null;
  const discountPercent = hasDiscount ? Math.round(((compareAt - price) / compareAt) * 100) : null;

  const classification = classifyProduct(raw, storeConfig);
  if (!classification) return null;

  const cleanDesc = stripHtml(raw.body_html).slice(0, 180);
  const titleLower = String(raw.title).toLowerCase();
  const isChildToy = /\b(doll|barbie|playset|kids)\b/i.test(titleLower);
  const genderTags = inferGenderTags(raw, storeConfig);
  const { personalityTags, occasionTags, relationshipTags } = deriveShopifyGiftTags(
    raw,
    storeConfig,
    genderTags
  );

  return {
    id: `shopify-${storeConfig.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${raw.id || raw.handle}`,
    title: String(raw.title).trim(),
    description: cleanDesc || `Live ${storeConfig.merchant} storefront listing.`,
    category: classification.category,
    interests: classification.interests,
    genderTags,
    personalityTags,
    occasionTags,
    relationshipTags,
    minAge: isChildToy ? 3 : 14,
    maxAge: isChildToy ? 14 : 75,
    price: Math.round(price),
    compareAtPrice,
    discountPercent,
    priceStatus: 'verified',
    currency: 'INR',
    imageUrl,
    imageType: 'marketplace',
    secondaryImageUrl,
    images,
    productUrl: `${storeConfig.baseUrl}/products/${String(raw.handle).trim()}`,
    merchant: storeConfig.merchant,
    availability: chosenVariant.available === true ? 'in_stock' : 'check_merchant',
    lastVerifiedAt: nowIso,
    source: 'shopify-storefront-api',
  };
}

async function fetchStoreCatalog(storeConfig, fetchImpl) {
  const endpoint = `${storeConfig.baseUrl}${storeConfig.feedPath}`;
  const response = await fetchImpl(endpoint, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'TheGiftLab/1.0 (+https://thegiftlab.app)',
    },
    signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`${storeConfig.merchant} returned HTTP ${response.status}`);
  }

  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType && !contentType.includes('json')) {
    throw new Error(`${storeConfig.merchant} returned non-JSON response (${contentType})`);
  }

  const data = await response.json();
  const rawProducts = Array.isArray(data?.products) ? data.products : [];
  const nowIso = new Date().toISOString().slice(0, 10);

  return rawProducts
    .map((item) => mapShopifyProductToGift(item, storeConfig, nowIso))
    .filter(Boolean);
}

async function loadAllShopifyFeeds(fetchImpl = fetch) {
  const settled = await Promise.allSettled(
    SHOPIFY_STORES.map((store) => fetchStoreCatalog(store, fetchImpl))
  );

  const products = [];
  const storeStatuses = [];

  settled.forEach((result, index) => {
    const store = SHOPIFY_STORES[index];
    if (result.status === 'fulfilled') {
      products.push(...result.value);
      storeStatuses.push({
        merchant: store.merchant,
        ok: true,
        count: result.value.length,
      });
    } else {
      storeStatuses.push({
        merchant: store.merchant,
        ok: false,
        count: 0,
        reason: result.reason?.message || 'Fetch failed',
      });
    }
  });

  cacheState = {
    fetchedAt: Date.now(),
    products,
    storeStatuses,
  };

  return cacheState;
}

export async function searchShopifyStorefrontProducts(
  intelligence,
  preferences,
  { fetchImpl = fetch, forceRefresh = false } = {}
) {
  try {
    const isFresh =
      !forceRefresh &&
      cacheState.products.length > 0 &&
      Date.now() - cacheState.fetchedAt < CACHE_TTL_MS;

    let snapshot;
    if (isFresh) {
      snapshot = cacheState;
    } else {
      if (!inflightRefresh) {
        inflightRefresh = loadAllShopifyFeeds(fetchImpl).finally(() => {
          inflightRefresh = null;
        });
      }
      snapshot = await inflightRefresh;
    }

    const interests = preferences?.interests || [];
    const subInterests = preferences?.subInterests || [];
    const allowBroader = Boolean(preferences?.allowBroaderSuggestions);

    const scoredCandidates = snapshot.products
      .map((product) => {
        const interestMatch =
          interests.length === 0 ||
          interests.some((interest) => matchProductToSingleInterest(product, interest, subInterests) > 0);
        const aiRel = computeAiKeywordRelevance(product, intelligence);
        return { product, interestMatch, aiHits: aiRel.hitCount, aiHasTerms: aiRel.hasTerms };
      })
      .filter(({ interestMatch, aiHits, aiHasTerms }) => {
        if (interestMatch) return true;
        if (!allowBroader) return false;
        return aiHasTerms ? aiHits > 0 : true;
      })
      .sort((a, b) => b.aiHits - a.aiHits);

    const relevantProducts = scoredCandidates.map((entry) => entry.product);
    const aiMatchedCount = scoredCandidates.filter((entry) => entry.aiHits > 0).length;

    const activeStores = snapshot.storeStatuses.filter((s) => s.ok).length;

    return {
      products: relevantProducts,
      status: {
        provider: 'shopify-storefront',
        configured: true,
        used: activeStores > 0,
        count: relevantProducts.length,
        aiMatchedCount,
        activeStores,
        totalStores: SHOPIFY_STORES.length,
        reason:
          activeStores === 0
            ? 'All public Shopify storefront feeds were unreachable.'
            : null,
      },
    };
  } catch (err) {
    return {
      products: [],
      status: {
        provider: 'shopify-storefront',
        configured: true,
        used: false,
        count: 0,
        reason: `Shopify storefront adapter failed: ${err.message}`,
      },
    };
  }
}