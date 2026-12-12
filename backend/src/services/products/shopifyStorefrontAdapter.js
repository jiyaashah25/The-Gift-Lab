import {
  computeAiKeywordRelevance,
  matchProductToSingleInterest,
} from '../matching/matchingEngine.js';
import { deriveGiftingIntentTags } from '../matching/giftingIntent.js';

const CACHE_TTL_MS = 15 * 60 * 1000;
const STORE_TIMEOUT_MS = 5000;

export const SHOPIFY_STORES = [
  {
    merchant: 'Chumbak',
    baseUrl: 'https://www.chumbak.com',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'GIVA',
    baseUrl: 'https://www.giva.co',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'boAt',
    baseUrl: 'https://www.boat-lifestyle.com',
    feedPath: '/products.json?limit=100',
    excludeTitlePattern: /\b(usb cable|type[- ]?c cable|charging cable|car charger|wall charger|power ?adapter)\b/i,
  },
  {
    merchant: 'Crossword',
    baseUrl: 'https://www.crossword.in',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Ugaoo',
    baseUrl: 'https://www.ugaoo.com',
    feedPath: '/collections/plants/products.json?limit=100',
  },
  {
    merchant: 'Heads Up For Tails',
    baseUrl: 'https://headsupfortails.com',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Vahdam',
    baseUrl: 'https://www.vahdam.in',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Blue Tokai',
    baseUrl: 'https://www.bluetokaicoffee.com',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Sleepy Owl',
    baseUrl: 'https://sleepyowl.co',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Snitch',
    baseUrl: 'https://www.snitch.co.in',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Mokobara',
    baseUrl: 'https://mokobara.com',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Bombay Shaving Company',
    baseUrl: 'https://bombayshavingcompany.com',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Mamaearth',
    baseUrl: 'https://www.mamaearth.in',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Boldfit',
    baseUrl: 'https://www.boldfit.com',
    feedPath: '/products.json?limit=100',
    excludeTitlePattern: /\b(camisole|crop top|leggings|shorts|skorts?|tights|sports bra|bras?|joggers|pants|track ?pants|t-?shirt|tee|tops?|tank|jacket|sweatshirt|jersey|innerwear|briefs|socks|vest|whey|creatine|bcaa|multivitamin|supplement|capsules|tablets|pre-?workout|protein powder)\b/i,
  },
  {
    merchant: 'Noise',
    baseUrl: 'https://www.gonoise.com',
    feedPath: '/products.json?limit=100',
    excludeTitlePattern: /\b(straps?|screen (protector|guard)|tempered glass|jr|junior)\b/i,
  },
  {
    merchant: 'Ant Esports',
    baseUrl: 'https://www.antesports.com',
    feedPath: '/products.json?limit=100',
  },
  {
    merchant: 'Genius Box',
    baseUrl: 'https://www.geniusbox.in',
    feedPath: '/products.json?limit=100',
    // Furniture-sized lab tables are not gifts for the quiz budgets or recipients.
    // Projectile and chemical kits are held back until a person has reviewed them for children.
    excludeTitlePattern: /\b(lab bench|learning table|learning play table|ballista|trebuchet|slingshot|catapult|launcher|explosive|toothpaste|fizzy|foam bullets?)\b/i,
    // Educational STEM and activity kits. The general classifier has no keyword for them,
    // so this rule applies only to this store.
    classifyAs: {
      pattern: /\b(stem|steam|science|experiments?|activity kit|building kit|diy|educational|puzzles?|learning)\b/i,
      interests: ['DIY and Crafts', 'Experiences and Activities'],
      category: 'Toys & Games',
    },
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
    pattern: /\b(yoga|dumbbell|kettlebell|resistance band|skipping rope|foam roller|gym|workout|shaker|badminton|racquet|cricket bat)\b/i,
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

// Store-specific classification, used only when the general classifier finds nothing.
function classifyWithStoreRule(raw, storeConfig) {
  const rule = storeConfig.classifyAs;
  if (!rule) return null;
  const tagsText = Array.isArray(raw?.tags) ? raw.tags.join(' ') : String(raw?.tags || '');
  const signalText = `${raw?.title || ''} ${raw?.product_type || ''} ${tagsText}`;
  if (!rule.pattern.test(signalText)) return null;
  return { interests: [...rule.interests], category: rule.category };
}

function classifyProduct(raw) {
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

  if (/\btravel\b/i.test(signalText)) {
    matchedInterests.add('Travel and Adventure');
  }
  if (matchedInterests.size === 0) return null;

  return {
    interests: [...matchedInterests],
    category: matchedCategory || 'Gift',
  };
}

const FEMALE_PRODUCT_NOUN_REGEX =
  /\b(?:mangalsutras?|anklets?|payals?|necklaces?|chokers?|earrings?|jhumkas?|stud earrings?|drop earrings?|hoop earrings?|bangles?|toe[- ]rings?|nose[- ]pins?|nose[- ]rings?|maang[- ]?tikkas?|kamarbandhs?|haath[- ]?phools?|pendants?|lockets?|lipsticks?|lip[- ]?gloss(?:es)?|kajals?|mascaras?|eyeliners?|eyeshadows?|blush(?:es)?|nail[- ]?polish(?:es)?|handbags?|clutches?|potlis?|sling bags?|heels?|stilettos?|sarees?|kurtis?|lehengas?|dupattas?|salwar)\b/i;

const RELATIONSHIP_LABELS = [
  'Mother', 'Father', 'Parent', 'Sister', 'Brother', 'Sibling',
  'Wife', 'Husband', 'Girlfriend', 'Boyfriend', 'Fiancé / Fiancée',
  'Partner', 'Partner / Spouse', 'Best Friend', 'Close Friend', 'Friend',
  'Female Friend', 'Male Friend', 'Cousin', 'Female Cousin', 'Male Cousin',
  'Daughter', 'Son', 'Grandmother', 'Grandfather', 'Aunt', 'Uncle', 'Niece',
  'Nephew', 'Colleague', 'Boss', 'Mentor', 'Teacher', 'Mentor / Teacher',
  'Classmate', 'Roommate',
];

const PERSONALITY_LABELS = [
  'Romantic', 'Sentimental', 'Personalized', 'Creative', 'Artistic', 'Playful',
  'Trendy', 'Minimalist', 'Practical', 'Thoughtful', 'Calm', 'Traditional',
  'Tech-savvy', 'Gamer', 'Bookworm', 'Experience-seeker',
];

const OCCASION_LABELS = [
  'Birthday', 'Wedding', 'Anniversary', "Valentine's Day", "Father's Day",
  "Mother's Day", 'Friendship Day', 'Graduation', 'Housewarming', 'Festivals',
  'Other',
];

function normalizeLabel(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function rawTagValues(raw) {
  if (Array.isArray(raw?.tags)) return raw.tags.map((tag) => String(tag).trim()).filter(Boolean);
  return String(raw?.tags || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function isExplicitLabel(label, tagValues, metadataText, allowTextMatch = false) {
  if (tagValues.some((tag) => normalizeLabel(tag) === normalizeLabel(label))) return true;
  if (!allowTextMatch) return false;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, "['’]?");
  return new RegExp(`\\b${escaped}\\b`, 'i').test(metadataText);
}

function inferGenderTags(raw) {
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
  return [];
}

function deriveShopifyGiftTags(raw) {
  const tagValues = rawTagValues(raw);
  const metadataText = [
    raw?.title,
    raw?.handle,
    raw?.product_type,
    stripHtml(raw?.body_html || ''),
    ...tagValues,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    relationshipTags: RELATIONSHIP_LABELS.filter((label) =>
      isExplicitLabel(label, tagValues, metadataText, true)
    ),
    personalityTags: PERSONALITY_LABELS.filter((label) =>
      isExplicitLabel(label, tagValues, metadataText, true)
    ),
    occasionTags: OCCASION_LABELS.filter((label) =>
      isExplicitLabel(label, tagValues, metadataText, label !== 'Other')
    ),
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

  const classification = classifyProduct(raw) || classifyWithStoreRule(raw, storeConfig);
  if (!classification) return null;

  const cleanDesc = stripHtml(raw.body_html).slice(0, 180);
  const genderTags = inferGenderTags(raw);
  const { personalityTags, occasionTags, relationshipTags } = deriveShopifyGiftTags(raw);
  const giftingIntentTags = deriveGiftingIntentTags({
    title: raw.title,
    description: cleanDesc,
    category: classification.category,
    interests: classification.interests,
    personalityTags,
    occasionTags,
    relationshipTags,
  });

  return {
    id: `shopify-${storeConfig.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${raw.id || raw.handle}`,
    marketplaceId: raw.id,
    sourceProductId: raw.id,
    brand: typeof raw.vendor === 'string' ? raw.vendor : null,
    sku: typeof chosenVariant.sku === 'string' ? chosenVariant.sku : null,
    gtin: typeof chosenVariant.barcode === 'string' ? chosenVariant.barcode : null,
    title: String(raw.title).trim(),
    description: cleanDesc,
    category: classification.category,
    interests: classification.interests,
    genderTags,
    personalityTags,
    occasionTags,
    relationshipTags,
    giftingIntentTags,
    // No age is invented from the title or store. Unknown suitability stays null.
    minAge: null,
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