import {
  isProductAvailable,
  isValidMerchantUrl,
  isWithinMaxBudget,
} from '../products/productNormalizer.js';
import {
  deriveGiftingIntentTags,
  getMatchedGiftingIntents,
  getOccasionGiftingIntents,
  getRelationshipGiftingIntents,
} from './giftingIntent.js';
import {
  getIntimateClassificationStatus,
  isTrustedRomantic,
} from '../products/trustedGiftClassifications.js';

/**
 * Custom Weighted Gift Matching Engine
 *
 * Formula:
 * Final Score = (0.35 * Interest Match) + (0.15 * Personality Match)
 *             + (0.40 * Relationship + Occasion Context) + (0.10 * Budget Match)
 *
 * Strict interest validation:
 * Every returned product MUST genuinely match at least one selected interest
 * (unless allowBroaderSuggestions is explicitly enabled).
 * Unrelated products are never returned just to pad results.
 */

// Youngest possible recipient in each group. Group-only selection uses this as the safety threshold.
const AGE_GROUP_YOUNGEST_AGE = {
  kids: 3,
  teens: 13,
  young_adults: 20,
  adults: 31,
  seniors: 60,
};
// Unknown age suitability is never treated as verified for these groups.
const GROUPS_REQUIRING_VERIFIED_AGE = new Set(['kids', 'teens']);
const MIN_CONTEXT_RELEVANCE_SCORE = 35;

// Strict interest aliases & domain-specific terms (no generic filler words like "gift" or "wireless")
const STRICT_INTEREST_MAP = {
  'technology and gadgets': {
    canonical: ['technology and gadgets', 'technology'],
    domainTerms: ['smartwatch', 'power bank', 'earbuds', 'headphones', 'projector', 'speaker', 'mx master', 'mouse', 'keyboard'],
  },
  technology: {
    canonical: ['technology', 'technology and gadgets'],
    domainTerms: ['smartwatch', 'power bank', 'earbuds', 'headphones', 'projector', 'speaker', 'mx master', 'mouse', 'keyboard'],
  },
  gaming: {
    canonical: ['gaming'],
    domainTerms: ['gaming', 'dualsense', 'ps5', 'headset', 'mechanical keyboard', 'board game'],
  },
  'fashion and accessories': {
    canonical: ['fashion and accessories', 'fashion'],
    domainTerms: ['watch', 'wristwatch', 'backpack', 'pendant', 'necklace'],
  },
  fashion: {
    canonical: ['fashion', 'fashion and accessories'],
    domainTerms: ['watch', 'wristwatch', 'backpack', 'pendant'],
  },
  'beauty and skincare': {
    canonical: ['beauty and skincare', 'beauty'],
    domainTerms: ['skincare', 'ayurvedic', 'cleanser', 'hydration', 'serum', 'makeup', 'lipstick', 'kajal'],
  },
  beauty: {
    canonical: ['beauty', 'beauty and skincare'],
    domainTerms: ['skincare', 'ayurvedic', 'cleanser', 'makeup', 'lipstick', 'kajal'],
  },
  makeup: {
    canonical: ['makeup'],
    domainTerms: ['makeup', 'lipstick', 'kajal', 'mascara', 'eye kit', 'primer'],
  },
  'fitness and sports': {
    canonical: ['fitness and sports', 'fitness', 'sports'],
    domainTerms: ['yoga', 'exercise mat', 'badminton', 'racquet', 'fitness', 'workout', 'smartwatch'],
  },
  fitness: {
    canonical: ['fitness', 'fitness and sports'],
    domainTerms: ['yoga', 'exercise mat', 'workout', 'fitness', 'smartwatch'],
  },
  sports: {
    canonical: ['sports', 'fitness and sports'],
    domainTerms: ['badminton', 'racquet', 'sports'],
  },
  'books and literature': {
    canonical: ['books and literature', 'books'],
    domainTerms: ['paperback', 'hardcover', 'book', 'manga', 'ikigai', 'atomic habits', 'psychology of money'],
  },
  books: {
    canonical: ['books', 'books and literature'],
    domainTerms: ['paperback', 'hardcover', 'book', 'manga'],
  },
  'art and creativity': {
    canonical: ['art and creativity', 'art'],
    domainTerms: ['sketch book', 'sketchbook', 'drawing', 'lego', 'instant camera'],
  },
  art: {
    canonical: ['art', 'art and creativity'],
    domainTerms: ['sketch book', 'sketchbook', 'drawing', 'lego'],
  },
  'music and instruments': {
    canonical: ['music and instruments', 'music'],
    domainTerms: ['headphones', 'earbuds', 'earphones', 'speaker', 'bluetooth speaker', 'neckband'],
  },
  music: {
    canonical: ['music', 'music and instruments'],
    domainTerms: ['headphones', 'earbuds', 'earphones', 'speaker'],
  },
  photography: {
    canonical: ['photography'],
    domainTerms: ['camera', 'instant camera', 'instax', 'kodak mini shot', 'tripod', 'ring light', 'studio led', 'film pack'],
  },
  'travel and adventure': {
    canonical: ['travel and adventure', 'travel'],
    domainTerms: ['backpack', 'power bank', 'tyre inflator', 'portable speaker', 'tripod'],
  },
  travel: {
    canonical: ['travel', 'travel and adventure'],
    domainTerms: ['backpack', 'power bank', 'tyre inflator', 'portable speaker'],
  },
  'food and cooking': {
    canonical: ['food and cooking'],
    domainTerms: ['air fryer', 'chocolate', 'french press', 'tea sampler', 'kitchen'],
  },
  'coffee and tea': {
    canonical: ['coffee and tea'],
    domainTerms: ['french press', 'coffee maker', 'tea sampler', 'loose-leaf'],
  },
  'home decor': {
    canonical: ['home decor'],
    domainTerms: ['peace lily', 'indoor', 'orchid', 'botanical', 'air fryer', 'fire tv', 'projector'],
  },
  stationery: {
    canonical: ['stationery'],
    domainTerms: ['ballpoint pen', 'parker jotter', 'sketch book', 'sketchbook'],
  },
  jewellery: {
    canonical: ['jewellery'],
    domainTerms: ['sterling silver', 'pendant', 'necklace', 'watch'],
  },
  'movies and entertainment': {
    canonical: ['movies and entertainment'],
    domainTerms: ['fire tv', 'projector', 'board game', 'headphones'],
  },
  'anime and pop culture': {
    canonical: ['anime and pop culture'],
    domainTerms: ['demon slayer', 'manga', 'anime'],
  },
  'cars and automobiles': {
    canonical: ['cars and automobiles'],
    domainTerms: ['tyre', 'car & bike', 'air compressor'],
  },
  pets: {
    canonical: ['pets'],
    domainTerms: ['dog toy', 'pet parent', 'heads up for tails'],
  },
  'gardening and nature': {
    canonical: ['gardening and nature'],
    domainTerms: ['peace lily', 'indoor', 'plant', 'botanical'],
  },
  'diy and crafts': {
    canonical: ['diy and crafts'],
    domainTerms: ['building set', 'lego', 'sketch book', 'sketchbook', 'film pack'],
  },
  'luxury and lifestyle': {
    canonical: ['luxury and lifestyle'],
    domainTerms: ['forest essentials', 'ayurvedic', 'sterling silver', 'ferrero rocher', 'mx master', 'vahdam', 'casio vintage'],
  },
  'experiences and activities': {
    canonical: ['experiences and activities'],
    domainTerms: ['board game', 'monopoly', 'instant camera', 'projector', 'badminton', 'speaker'],
  },
  'personalised gifts': {
    canonical: ['personalised gifts'],
    domainTerms: ['instant camera', 'instax', 'kodak mini shot', 'sterling silver', 'pendant', 'parker jotter'],
  },
};

// Maps all 39 personality traits into canonical product personalityTags + semantic keywords
const PERSONALITY_TRAIT_MAP = {
  creative: ['creative', 'artistic', 'diy enthusiast'],
  artistic: ['artistic', 'creative'],
  adventurous: ['adventurous', 'experience-seeker', 'spontaneous', 'travel enthusiast'],
  introverted: ['introverted', 'homebody', 'calm', 'bookworm'],
  extroverted: ['extroverted', 'social butterfly', 'playful'],
  ambitious: ['ambitious', 'practical', 'organised', 'intellectual'],
  intellectual: ['intellectual', 'bookworm', 'curious', 'minimalist'],
  practical: ['practical', 'organised', 'minimalist'],
  minimalist: ['minimalist', 'calm', 'practical'],
  'luxury-loving': ['luxury-loving', 'sentimental', 'fashion-conscious'],
  'tech-savvy': ['tech-savvy', 'gamer', 'practical'],
  'fashion-conscious': ['fashion-conscious', 'trendy', 'luxury-loving'],
  trendy: ['trendy', 'fashion-conscious', 'playful'],
  traditional: ['traditional', 'sentimental', 'calm'],
  sentimental: ['sentimental', 'romantic', 'traditional'],
  romantic: ['romantic', 'sentimental', 'luxury-loving'],
  funny: ['funny', 'playful', 'extroverted'],
  playful: ['playful', 'funny', 'gamer', 'extroverted'],
  sporty: ['sporty', 'fitness enthusiast', 'competitive', 'adventurous'],
  'fitness enthusiast': ['fitness enthusiast', 'sporty', 'practical'],
  bookworm: ['bookworm', 'intellectual', 'introverted', 'calm'],
  'music lover': ['music lover', 'trendy', 'extroverted'],
  foodie: ['foodie', 'homebody', 'luxury-loving'],
  'travel enthusiast': ['travel enthusiast', 'adventurous', 'experience-seeker'],
  'nature lover': ['nature lover', 'eco-conscious', 'calm'],
  'social butterfly': ['social butterfly', 'extroverted', 'playful'],
  homebody: ['homebody', 'introverted', 'calm'],
  organised: ['organised', 'practical', 'minimalist'],
  spontaneous: ['spontaneous', 'adventurous', 'experience-seeker'],
  curious: ['curious', 'intellectual', 'creative'],
  competitive: ['competitive', 'gamer', 'sporty'],
  calm: ['calm', 'minimalist', 'spiritual', 'nature lover'],
  spiritual: ['spiritual', 'calm', 'traditional'],
  'eco-conscious': ['eco-conscious', 'nature lover', 'minimalist'],
  collector: ['collector', 'sentimental', 'creative'],
  gamer: ['gamer', 'tech-savvy', 'competitive'],
  'beauty enthusiast': ['beauty enthusiast', 'fashion-conscious', 'trendy'],
  'diy enthusiast': ['diy enthusiast', 'creative', 'artistic'],
  'experience-seeker': ['experience-seeker', 'adventurous', 'spontaneous'],
};

// Maps all 33 relationship options (+ legacy labels) to tone & gift affinities
const RELATIONSHIP_PROFILE_MAP = {
  mother: { tags: ['mother', 'parent'], tones: ['sentimental', 'calm', 'homebody', 'traditional', 'nature lover'] },
  father: { tags: ['father', 'parent'], tones: ['practical', 'minimalist', 'tech-savvy', 'traditional'] },
  parent: { tags: ['parent', 'mother', 'father'], tones: ['practical', 'sentimental', 'homebody', 'calm'] },
  sister: { tags: ['sister', 'sibling'], tones: ['trendy', 'creative', 'fashion-conscious', 'playful', 'beauty enthusiast'] },
  brother: { tags: ['brother', 'sibling'], tones: ['tech-savvy', 'gamer', 'sporty', 'practical', 'trendy'] },
  sibling: { tags: ['sibling', 'sister', 'brother'], tones: ['playful', 'trendy', 'practical', 'creative'] },
  wife: { tags: ['wife', 'partner', 'partner / spouse'], tones: ['romantic', 'sentimental', 'luxury-loving', 'beauty enthusiast'] },
  husband: { tags: ['husband', 'partner', 'partner / spouse'], tones: ['romantic', 'practical', 'tech-savvy', 'luxury-loving'] },
  girlfriend: { tags: ['girlfriend', 'partner', 'partner / spouse'], tones: ['romantic', 'sentimental', 'trendy', 'creative', 'beauty enthusiast'] },
  boyfriend: { tags: ['boyfriend', 'partner', 'partner / spouse'], tones: ['romantic', 'tech-savvy', 'gamer', 'trendy', 'adventurous'] },
  'fiancé / fiancée': { tags: ['fiancé / fiancée', 'partner', 'wife', 'husband'], tones: ['romantic', 'sentimental', 'luxury-loving'] },
  partner: {
    tags: ['partner', 'partner / spouse', 'wife', 'husband', 'girlfriend', 'boyfriend', 'fiancé / fiancée'],
    tones: ['romantic', 'sentimental', 'practical'],
  },
  'partner / spouse': { tags: ['partner / spouse', 'partner', 'wife', 'husband'], tones: ['romantic', 'sentimental', 'luxury-loving'] },
  'best friend': { tags: ['best friend', 'close friend', 'friend'], tones: ['playful', 'sentimental', 'trendy', 'creative', 'experience-seeker'] },
  'close friend': { tags: ['close friend', 'best friend', 'friend'], tones: ['sentimental', 'playful', 'creative', 'practical'] },
  friend: { tags: ['friend', 'best friend', 'close friend'], tones: ['practical', 'trendy', 'playful'] },
  'female friend': { tags: ['female friend', 'friend', 'best friend'], tones: ['trendy', 'creative', 'beauty enthusiast', 'sentimental'] },
  'male friend': { tags: ['male friend', 'friend', 'best friend'], tones: ['tech-savvy', 'gamer', 'practical', 'sporty'] },
  cousin: { tags: ['cousin', 'sibling'], tones: ['playful', 'trendy', 'creative'] },
  'female cousin': { tags: ['female cousin', 'cousin'], tones: ['trendy', 'creative', 'beauty enthusiast'] },
  'male cousin': { tags: ['male cousin', 'cousin'], tones: ['gamer', 'tech-savvy', 'sporty', 'playful'] },
  daughter: { tags: ['daughter'], tones: ['creative', 'playful', 'trendy', 'sentimental'] },
  granddaughter: { tags: ['granddaughter'], tones: ['creative', 'playful', 'trendy', 'sentimental'] },
  son: { tags: ['son'], tones: ['playful', 'gamer', 'sporty', 'tech-savvy', 'creative'] },
  grandmother: { tags: ['grandmother'], tones: ['sentimental', 'calm', 'traditional', 'homebody', 'spiritual'] },
  grandfather: { tags: ['grandfather'], tones: ['traditional', 'calm', 'practical', 'bookworm'] },
  aunt: { tags: ['aunt'], tones: ['sentimental', 'calm', 'traditional', 'luxury-loving'] },
  uncle: { tags: ['uncle'], tones: ['practical', 'traditional', 'tech-savvy', 'foodie'] },
  niece: { tags: ['niece'], tones: ['playful', 'creative', 'trendy'] },
  nephew: { tags: ['nephew'], tones: ['playful', 'gamer', 'sporty', 'creative'] },
  colleague: { tags: ['colleague'], tones: ['practical', 'minimalist', 'organised', 'ambitious'] },
  boss: { tags: ['boss', 'mentor'], tones: ['luxury-loving', 'minimalist', 'practical', 'organised'] },
  mentor: { tags: ['mentor', 'teacher', 'mentor / teacher'], tones: ['intellectual', 'minimalist', 'calm', 'sentimental'] },
  teacher: { tags: ['teacher', 'mentor', 'mentor / teacher'], tones: ['sentimental', 'calm', 'practical', 'bookworm'] },
  'mentor / teacher': { tags: ['mentor / teacher', 'mentor', 'teacher'], tones: ['intellectual', 'calm', 'sentimental'] },
  classmate: { tags: ['classmate', 'friend'], tones: ['practical', 'trendy', 'playful', 'ambitious'] },
  roommate: { tags: ['roommate', 'friend'], tones: ['practical', 'homebody', 'playful', 'foodie'] },
  other: { tags: [], tones: ['practical', 'sentimental'] },
};

// Relationship labels are compared on a normalised key so casing, accents and punctuation never create false mismatches.
export function normalizeRelationshipKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const PROFILE_BY_RELATIONSHIP_KEY = new Map(
  Object.entries(RELATIONSHIP_PROFILE_MAP).map(([key, profile]) => [normalizeRelationshipKey(key), profile])
);

// Recognised recipient labels: every profile key and alias tag. 'other' is a neutral fallback, not a recipient tag.
const RECOGNISED_RELATIONSHIP_KEYS = new Set(
  Object.entries(RELATIONSHIP_PROFILE_MAP).flatMap(([key, profile]) =>
    [key, ...profile.tags].map(normalizeRelationshipKey)
  ).filter((key) => key && key !== 'other')
);

/**
 * Explicit relationship compatibility gate.
 * - No recognised relationship tags on the product: neutral, returns true.
 * - Recognised tags present: at least one must be the selected recipient or one of its existing aliases.
 * - Interest, personality, occasion and intent signals are intentionally not consulted here.
 */
export function isRelationshipCompatible(product, relationship) {
  const selectedKey = normalizeRelationshipKey(relationship);
  // 'Other' and an empty selection mean the recipient is unspecified, so no explicit relationship gate applies.
  if (!selectedKey || selectedKey === 'other') return true;

  const productKeys = (product?.relationshipTags || [])
    .map(normalizeRelationshipKey)
    .filter((key) => RECOGNISED_RELATIONSHIP_KEYS.has(key));
  if (productKeys.length === 0) return true;

  const profile = PROFILE_BY_RELATIONSHIP_KEY.get(selectedKey);
  const allowed = new Set([selectedKey, ...(profile?.tags || []).map(normalizeRelationshipKey)]);
  return productKeys.some((key) => allowed.has(key));
}

function normalizeTokens(values = []) {
  return values.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
}

function containsTokenPhrase(text, rawPhrase) {
  const phrase = String(rawPhrase || '').trim().toLowerCase();
  if (!phrase) return false;

  const escapedPhrase = phrase
    .split(/\s+/)
    .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const pluralSuffix = phrase.split(/\s+/).at(-1).endsWith('s') ? '' : 's?';
  return new RegExp(`(?:^|[^a-z0-9])${escapedPhrase}${pluralSuffix}(?=$|[^a-z0-9])`, 'i').test(text);
}

/**
 * Checks strictly whether a product matches a specific user-selected interest.
 * Returns a match strength: 1.0 (direct canonical match), 0.75 (strict domain keyword match), or 0 (no match).
 */
// Pet-care products are only relevant to a pet interest. Without this guard, a personalised dog collar
// matched "Personalised Gifts" and was shown to a human recipient.
const PET_CATEGORIES = new Set(['pet care', 'pet care & travel']);
const PET_INTERESTS = new Set(['pets']);

export function matchProductToSingleInterest(product, rawInterest, subInterests = []) {
  const token = String(rawInterest || '').trim().toLowerCase();
  if (!token) return 0;
  const productCategory = String(product.category || '').trim().toLowerCase();
  if (PET_CATEGORIES.has(productCategory) && !PET_INTERESTS.has(token)) return 0;

  const productInterests = normalizeTokens(product.interests || []);
  const textBlob = `${product.title} ${product.description} ${product.category}`.toLowerCase();
  const entry = STRICT_INTEREST_MAP[token];

  if (entry) {
    if (entry.canonical.some((c) => productInterests.includes(c))) {
      return 1;
    }
    const categoryTokens = normalizeTokens(product.category ? [product.category] : []);
    if (categoryTokens.length > 0 && !entry.canonical.some((c) => categoryTokens.includes(c))) {
      return 0;
    }
    const domainHits = entry.domainTerms.filter((term) => containsTokenPhrase(textBlob, term)).length;
    if (domainHits > 0) {
      return 0.75;
    }
    return 0;
  }

  // Unknown/custom interest: require exact tag or exact phrase in product metadata
  if (productInterests.includes(token)) return 1;
  if (containsTokenPhrase(textBlob, token)) return 0.75;

  // Also check subInterests if relevant
  const subMatch = normalizeTokens(subInterests).some((sub) => containsTokenPhrase(textBlob, sub));
  return subMatch ? 0.5 : 0;
}

/**
 * Scores how closely a product aligns with Gemini-generated categories, productTypes, and keywords.
 */
export function computeAiKeywordRelevance(product, aiIntelligence = {}) {
  const textBlob = `${product?.title || ''} ${product?.description || ''} ${product?.category || ''}`.toLowerCase();
  const byInterest = Object.values(aiIntelligence?.keywordsByInterest || {}).flat();
  const keywordTerms = normalizeTokens([
    ...(aiIntelligence?.keywords || []),
    ...byInterest,
  ]);
  const productTypeTerms = normalizeTokens([
    ...(aiIntelligence?.productTypes || []),
    ...(aiIntelligence?.categories || []),
  ]);

  const uniqueKeywords = Array.from(new Set(keywordTerms));
  const uniqueTypes = Array.from(new Set(productTypeTerms));

  const matchedKeywords = uniqueKeywords.filter(
    (kw) => kw.length >= 3 && containsTokenPhrase(textBlob, kw)
  );
  const matchedTypes = uniqueTypes.filter(
    (pt) => pt.length >= 3 && containsTokenPhrase(textBlob, pt)
  );

  return {
    hitCount: matchedKeywords.length + matchedTypes.length,
    matchedKeywords,
    matchedTypes,
    hasTerms: uniqueKeywords.length > 0 || uniqueTypes.length > 0,
  };
}

function computeStrictInterestScore(preferences, product, aiIntelligence = {}) {
  const userInterests = preferences.interests || [];
  if (userInterests.length === 0) return { score: 0, matchedInterests: [], aiHits: 0 };

  const matchedInterests = [];
  let totalStrength = 0;

  for (const interest of userInterests) {
    const strength = matchProductToSingleInterest(product, interest, preferences.subInterests);
    if (strength > 0) {
      matchedInterests.push(interest);
      totalStrength += strength;
    }
  }

  const aiRel = computeAiKeywordRelevance(product, aiIntelligence);

  // Strict check: if no selected interest matched, score is 0 (unless AI broader matching runs separately)
  if (matchedInterests.length === 0) {
    return {
      score: 0,
      matchedInterests: [],
      aiHits: aiRel.hitCount,
      aiHasTerms: aiRel.hasTerms,
    };
  }

  // Reserve headroom above 82 when AI/subcategory signals are active so Gemini differentiation isn't clamped at 100
  const hasRefinementSignals =
    aiRel.hasTerms || (preferences.subInterests && preferences.subInterests.length > 0);
  const singleBaseCeiling = hasRefinementSignals ? 82 : 100;

  let score =
    userInterests.length === 1
      ? totalStrength * singleBaseCeiling
      : 52 + (totalStrength / userInterests.length) * (hasRefinementSignals ? 30 : 48);

  // Subcategory focus boost
  const textBlob = `${product.title} ${product.description} ${product.category}`.toLowerCase();
  const subHits = normalizeTokens(preferences.subInterests || []).filter((sub) =>
    containsTokenPhrase(textBlob, sub)
  ).length;
  if (subHits > 0) {
    score = Math.min(100, score + Math.min(12, subHits * 6));
  }

  // Meaningful boost from Gemini keywords & productTypes (up to +18 points on the interest score)
  if (aiRel.hitCount > 0) {
    const aiBoost = Math.min(18, aiRel.matchedTypes.length * 7 + aiRel.matchedKeywords.length * 5);
    score = Math.min(100, score + aiBoost);
  }

  return {
    score: Math.round(Math.max(0, Math.min(100, score))),
    matchedInterests,
    aiHits: aiRel.hitCount,
    aiHasTerms: aiRel.hasTerms,
    matchedAiTerms: [...aiRel.matchedTypes, ...aiRel.matchedKeywords],
  };
}

const ROMANTIC_PARTNER_RELATIONSHIPS = new Set([
  'boyfriend',
  'girlfriend',
  'husband',
  'wife',
  'partner',
  'partner / spouse',
  'fiancé / fiancée',
]);

const MALE_RELATIONSHIPS = new Set([
  'boyfriend',
  'husband',
  'brother',
  'father',
  'son',
  'uncle',
  'grandfather',
  'nephew',
  'male friend',
  'male cousin',
]);

const FEMALE_RELATIONSHIPS = new Set([
  'girlfriend',
  'wife',
  'sister',
  'mother',
  'daughter',
  'aunt',
  'grandmother',
  'niece',
  'female friend',
  'female cousin',
]);

const UTILITARIAN_GIFT_REGEX =
  /\b(?:power ?bank|powerbank|charger|charging cable|usb cable|data cable|adapter|extension cord|webcam|router|mouse ?pad|neckband|wired earphones?|earphones?|airdopes|earbuds?|weighing scale|shaker|tyre inflator|watering can|catnip|litter)\b/i;

const GIFT_SET_PACK_REGEX = /\b(?:gift ?box|gift ?set|hamper|combo|luxury|signature|couple)\b/i;

function isUtilitarianGift(product) {
  const title = String(product?.title || '');
  return UTILITARIAN_GIFT_REGEX.test(title) && !GIFT_SET_PACK_REGEX.test(title);
}

function computePersonalityScore(userPersonalities = [], product) {
  const targetTokens = normalizeTokens(userPersonalities);
  const productTraits = new Set(normalizeTokens(product.personalityTags || []));
  if (targetTokens.length === 0) return 0;

  let matchedUnits = 0;
  for (const trait of targetTokens) {
    if (productTraits.has(trait)) {
      matchedUnits += 1;
      continue;
    }
    const aliases = PERSONALITY_TRAIT_MAP[trait] || [trait];
    if (aliases.some((alias) => productTraits.has(alias))) {
      matchedUnits += 0.8;
    }
  }

  return Math.round(Math.max(0, Math.min(100, (matchedUnits / targetTokens.length) * 100)));
}

function computeOccasionScore(occasion, product) {
  const target = String(occasion || '').trim().toLowerCase();
  const tags = normalizeTokens(product.occasionTags || []);
  if (!target) return 0;
  if (tags.includes(target)) return 100;
  if (tags.some((t) => t.includes(target) || target.includes(t))) return 75;
  return 0;
}

function computeIntentFitScore(productIntents, desiredIntents) {
  const desired = new Set(desiredIntents);
  const matched = productIntents.filter((intent) => desired.has(intent));
  if (matched.length === 0) return { score: 0, matched };
  return {
    score: Math.min(100, 40 + (matched.length - 1) * 20),
    matched,
  };
}

function computeGiftingContext(product, preferences, matchedInterests) {
  const productIntents = deriveGiftingIntentTags(product);
  const relationshipIntents = getRelationshipGiftingIntents(preferences.relationship);
  const occasionIntents = getOccasionGiftingIntents(preferences.occasion);
  const relationshipIntentFit = computeIntentFitScore(productIntents, relationshipIntents);
  const occasionIntentFit = computeIntentFitScore(productIntents, occasionIntents);
  const combinedIntentFit = computeIntentFitScore(productIntents, [
    ...new Set([...relationshipIntents, ...occasionIntents]),
  ]);
  const relationshipScore = Math.max(
    computeRelationshipAffinity(product, preferences.relationship),
    relationshipIntentFit.score,
    matchedInterests.length > 0 && relationshipIntents.includes('interest based') ? 40 : 0
  );
  const occasionScore = Math.max(
    computeOccasionScore(preferences.occasion, product),
    occasionIntentFit.score
  );
  const contextScore = Math.round(
    relationshipScore * 0.4 + occasionScore * 0.35 + combinedIntentFit.score * 0.25
  );

  return {
    contextScore,
    relationshipScore,
    occasionScore,
    productIntents,
    matchedIntents: getMatchedGiftingIntents(
      productIntents,
      preferences.relationship,
      preferences.occasion
    ),
  };
}

function computeBudgetScore(price, priceStatus, minBudget, maxBudget) {
  if (price === null || price === undefined || priceStatus === 'unavailable') {
    return 40;
  }
  if (price > maxBudget) {
    return 0;
  }
  if (price >= minBudget && price <= maxBudget) {
    const span = Math.max(1, maxBudget - minBudget);
    const midpoint = minBudget + span * 0.6;
    const distance = Math.abs(price - midpoint) / span;
    return Math.round(Math.max(75, Math.min(100, 100 - distance * 25)));
  }
  const ratio = minBudget > 0 ? price / minBudget : 1;
  return Math.round(Math.max(45, Math.min(80, 45 + ratio * 35)));
}

// The quiz's "Teens" bucket spans 13-19, so it contains exact ages 18 and 19. Those recipients are adults.
const ADULT_AGE = 18;

/**
 * Whether products with unknown age suitability must be withheld for this recipient.
 * - Kids and Teens groups: yes, unknown suitability is never treated as verified.
 * - Exception: the Teens bucket with an exact integer age of 18 or older. That recipient is an adult,
 *   so the minors-only rule no longer applies. A group alone, a missing, decimal or malformed age,
 *   and every exact age below 18 keep the strict behaviour.
 * - Products with a verified minAge are still compared against the exact age either way.
 */
function requiresVerifiedProductAge(preferences) {
  if (!GROUPS_REQUIRING_VERIFIED_AGE.has(preferences.ageGroup)) return false;
  const isExactAdult =
    preferences.ageGroup === 'teens' &&
    Number.isInteger(preferences.age) &&
    preferences.age >= ADULT_AGE;
  return !isExactAdult;
}

/**
 * Age-safety gate.
 * - Verified minAge must be <= the exact age when one is given, otherwise <= the youngest age in the group.
 * - Unknown minAge is excluded for minors (Kids, and Teens unless an exact age of 18+ is given) and allowed otherwise.
 * - No maximum age is ever applied.
 */
export function evaluateAgeSuitability(product, preferences) {
  const group = preferences.ageGroup;
  const productMin = Number.isFinite(product.minAge) ? product.minAge : null;

  if (productMin === null) {
    return { eligible: !requiresVerifiedProductAge(preferences) };
  }

  const threshold = Number.isFinite(preferences.age)
    ? preferences.age
    : AGE_GROUP_YOUNGEST_AGE[group];
  if (threshold === undefined) {
    return { eligible: true };
  }
  return { eligible: productMin <= threshold };
}

function recordAgeExclusion(counts, product, preferences) {
  for (const interest of preferences.interests || []) {
    if (matchProductToSingleInterest(product, interest, preferences.subInterests) > 0) {
      counts[interest] = (counts[interest] || 0) + 1;
    }
  }
}

function computeRelationshipAffinity(product, relationship) {
  const relKey = String(relationship || '').trim().toLowerCase();
  if (!relKey) return 0;

  const relTags = normalizeTokens(product.relationshipTags || []);
  const profile = RELATIONSHIP_PROFILE_MAP[relKey];
  const isRomanticRel = ROMANTIC_PARTNER_RELATIONSHIPS.has(relKey);
  const utilitarian = isRomanticRel && isUtilitarianGift(product);

  if (relTags.includes(relKey)) {
    return utilitarian ? 30 : 100;
  }
  if (profile?.tags?.some((alias) => relTags.includes(alias))) {
    return utilitarian ? 25 : 80;
  }

  const productTraits = new Set(normalizeTokens(product.personalityTags || []));
  if (profile?.tones?.some((tone) => productTraits.has(tone))) {
    return utilitarian ? 15 : 50;
  }

  return 0;
}

function computeSoftGenderSignal(product, gender) {
  const normalized = String(gender || '').trim().toLowerCase();
  if (!normalized || (normalized !== 'male' && normalized !== 'female' && normalized !== 'other')) {
    return 0;
  }

  const explicitTags = normalizeTokens(product.genderTags || []);
  if (explicitTags.length > 0) {
    if (explicitTags.includes(normalized) || explicitTags.includes('unisex')) {
      return 65;
    }
    return 35;
  }

  const blob = `${product.title} ${product.description}`.toLowerCase();
  if (normalized === 'male') {
    if (/\b(men's|for men|mens)\b/.test(blob)) return 65;
    if (/\b(women's|for women|womens)\b/.test(blob)) return 40;
  } else if (normalized === 'female') {
    if (/\b(women's|for women|womens)\b/.test(blob)) return 65;
    if (/\b(men's|for men|mens)\b/.test(blob)) return 40;
  }
  return 50;
}

function hasExplicitGenderMismatch(product, gender, relationship = '') {
  const normalized = String(gender || '').trim().toLowerCase();
  const relKey = String(relationship || '').trim().toLowerCase();
  let effectiveGender = null;

  if (normalized === 'male' || normalized === 'female') {
    effectiveGender = normalized;
  } else if (MALE_RELATIONSHIPS.has(relKey)) {
    effectiveGender = 'male';
  } else if (FEMALE_RELATIONSHIPS.has(relKey)) {
    effectiveGender = 'female';
  } else {
    return false;
  }

  const genderTags = normalizeTokens(product.genderTags || []);
  if (genderTags.includes('unisex') || genderTags.includes(effectiveGender)) {
    return false;
  }

  const oppositeGender = effectiveGender === 'male' ? 'female' : 'male';
  if (genderTags.includes(oppositeGender)) {
    return true;
  }

  const textBlob = `${product.title || ''} ${product.description || ''} ${product.category || ''}`.toLowerCase();
  if (/\b(?:unisex|gender[- ]neutral|all genders|for couples?|his & her|his and her)\b/.test(textBlob)) {
    return false;
  }

  const isMaleSpecific =
    /\b(?:men(?:'s)?|mens|gentlemen|for him|boy(?:'s)?|boys|boyfriend|husband|beard|shaving|razor|aftershave)\b/.test(textBlob);
  const isFemaleSpecific =
    /\b(?:mangalsutras?|anklets?|payals?|necklaces?|chokers?|earrings?|jhumkas?|stud earrings?|drop earrings?|hoop earrings?|bangles?|toe[- ]rings?|nose[- ]pins?|nose[- ]rings?|maang[- ]?tikkas?|pendants?|lockets?|lipsticks?|lip[- ]?gloss(?:es)?|kajals?|mascaras?|eyeliners?|handbags?|clutches?|potlis?|sarees?|kurtis?|lehengas?|women(?:'s)?|womens|woman(?:'s)?|ladies|for her|bridal|bride|girlfriend|wife)\b/.test(textBlob);

  if (effectiveGender === 'male') {
    if (isFemaleSpecific && !isMaleSpecific) return true;
    const relTags = new Set(normalizeTokens(product.relationshipTags || []));
    const interestBlob = `${product.category || ''} ${(product.interests || []).join(' ')}`.toLowerCase();
    const isPersonalStyleOrJewellery = /\b(?:jewellery|makeup|beauty|skincare|fashion)\b/.test(interestBlob);
    if (
      isPersonalStyleOrJewellery &&
      !isMaleSpecific &&
      relTags.size > 0 &&
      ['girlfriend', 'wife', 'mother', 'sister', 'daughter', 'female friend', 'female cousin'].some((t) => relTags.has(t)) &&
      !['boyfriend', 'husband', 'partner', 'partner / spouse', 'brother', 'father', 'son', 'friend', 'best friend'].some((t) => relTags.has(t))
    ) {
      return true;
    }
    return false;
  }

  if (isMaleSpecific && !isFemaleSpecific) return true;
  const relTags = new Set(normalizeTokens(product.relationshipTags || []));
  const interestBlob = `${product.category || ''} ${(product.interests || []).join(' ')}`.toLowerCase();
  const isPersonalStyleOrJewellery = /\b(?:jewellery|makeup|beauty|skincare|fashion)\b/.test(interestBlob);
  return (
    isPersonalStyleOrJewellery &&
    !isFemaleSpecific &&
    relTags.size > 0 &&
    ['boyfriend', 'husband', 'father', 'brother', 'son', 'male friend', 'male cousin'].some((t) => relTags.has(t)) &&
    !['girlfriend', 'wife', 'partner', 'partner / spouse', 'sister', 'mother', 'daughter', 'friend', 'best friend'].some((t) => relTags.has(t))
  );
}

function buildMatchExplanation(product, preferences, matchedInterests, context, matchedAiTerms = []) {
  const reasons = [];

  if (matchedInterests.length > 0) {
    const interestLabel = matchedInterests.slice(0, 3).join(' & ');
    reasons.push(`matches your ${interestLabel} interest${matchedInterests.length > 1 ? 's' : ''}`);
  }

  if (product.category) {
    reasons.push(`in ${product.category}`);
  }

  if (Array.isArray(matchedAiTerms) && matchedAiTerms.length > 0) {
    reasons.push(`matches "${matchedAiTerms.slice(0, 2).join('", "')}"`);
  }

  const productTraits = new Set(normalizeTokens(product.personalityTags || []));
  const matchedPersonality = (preferences.personality || []).filter((raw) => {
    const t = raw.trim().toLowerCase();
    const aliases = PERSONALITY_TRAIT_MAP[t] || [t];
    return productTraits.has(t) || aliases.some((a) => productTraits.has(a));
  });
  if (matchedPersonality.length > 0) {
    const traits = matchedPersonality.slice(0, 2).map((t) => t.toLowerCase()).join(' and ');
    reasons.push(`suits ${/^[aeiou]/.test(traits) ? 'an' : 'a'} ${traits} person`);
  }

  const matchedOccasion = (product.occasionTags || []).find(
    (occ) => occ.toLowerCase() === String(preferences.occasion || '').toLowerCase()
  );
  if (context.matchedIntents.length > 0) {
    reasons.push(
      `fits your ${preferences.relationship} + ${preferences.occasion} context (gift style: ${context.matchedIntents.join(', ')})`
    );
  } else {
    if (matchedOccasion) reasons.push(`tagged for ${matchedOccasion}`);
    if (context.relationshipScore >= 80 && preferences.relationship && preferences.relationship !== 'Other') {
      reasons.push(`tagged as a fit for your ${preferences.relationship}`);
    }
  }

  if (product.price !== null && product.price <= preferences.maxBudget) {
    if (product.price >= preferences.minBudget) {
      reasons.push(
        `within ₹${preferences.minBudget.toLocaleString('en-IN')}–₹${preferences.maxBudget.toLocaleString('en-IN')}`
      );
    } else {
      reasons.push(`under your ₹${preferences.maxBudget.toLocaleString('en-IN')} budget`);
    }
  }

  if (reasons.length === 0) {
    return matchedInterests.length > 0
      ? `Matches ${matchedInterests.slice(0, 3).join(' & ')}.`
      : 'Matches verified product metadata for your selected gifting context.';
  }

  const first = reasons[0].charAt(0).toUpperCase() + reasons[0].slice(1);
  const rest = reasons.slice(1);
  return rest.length > 0 ? `${first}, ${rest.join(', ')}.` : `${first}.`;
}

// Relationships permitted to receive intimate products. Exact-match after normalisation only.
const INTIMATE_ELIGIBLE_RELATIONSHIPS = new Set(['boyfriend', 'girlfriend', 'husband', 'wife']);
const MIN_INTIMATE_RECIPIENT_AGE = 21;

export function isValentinesDayOccasion(occasion) {
  // Apostrophes are removed before normalising so 'Valentines Day' and "Valentine's Day" are treated alike.
  return normalizeRelationshipKey(String(occasion || '').replace(/['’]/g, '')) === 'valentines day';
}

/**
 * Intimate products require an exact, verified numeric age of 21 or older AND an explicitly
 * permitted relationship. Age groups never count as proof of age.
 */
export function isIntimateRecipientEligible(preferences) {
  return (
    Number.isInteger(preferences?.age) &&
    preferences.age >= MIN_INTIMATE_RECIPIENT_AGE &&
    INTIMATE_ELIGIBLE_RELATIONSHIPS.has(normalizeRelationshipKey(preferences.relationship))
  );
}

export function scoreAndRankProducts(products, preferences, aiIntelligence = { keywords: [] }) {
  const scored = [];
  const allowBroader = Boolean(preferences.allowBroaderSuggestions);
  // Romantic mode applies only to partner relationships. Valentine's Day or romantic intent with a
  // family member or friend falls back to normal results instead of demanding romantic-only products.
  const isPartnerRelationship = ROMANTIC_PARTNER_RELATIONSHIPS.has(
    String(preferences.relationship || '').trim().toLowerCase()
  );
  const romanticMode =
    (isValentinesDayOccasion(preferences.occasion) || preferences.romanticIntent === true) &&
    isPartnerRelationship;
  const relationshipIntents = getRelationshipGiftingIntents(preferences.relationship);
  const occasionIntents = getOccasionGiftingIntents(preferences.occasion);
  const ageExcludedByInterest = {};
  // Products that passed every hard gate but match none of the selected interests. Never shown unless
  // strict matching returns nothing at all (see buildInterestFallback).
  const fallbackCandidates = [];

  for (const product of products) {
    // Hard link, availability, and maximum-budget gates (never bypassed by score bonuses)
    if (!isValidMerchantUrl(product.productUrl)) {
      continue;
    }

    if (!isProductAvailable(product)) {
      continue;
    }

    if (!isWithinMaxBudget(product, preferences.maxBudget)) {
      continue;
    }

    // Keep gender as a soft preference unless the product is explicitly gender-specific.
    if (hasExplicitGenderMismatch(product, preferences.gender, preferences.relationship)) {
      continue;
    }

    const ageCheck = evaluateAgeSuitability(product, preferences);
    if (!ageCheck.eligible) {
      recordAgeExclusion(ageExcludedByInterest, product, preferences);
      continue;
    }

    // Explicit recipient tags that do not match the selected recipient exclude the product outright.
    if (!isRelationshipCompatible(product, preferences.relationship)) {
      continue;
    }

    // Intimate gate: explicit trusted classification AND exact age >= 21 AND an permitted relationship.
    // Applied before interest, personality, occasion and broader-suggestion handling, so none can bypass it.
    // An intimate ID reused with a mismatched identity is always rejected (fail closed).
    const intimateStatus = getIntimateClassificationStatus(product);
    if (intimateStatus === 'untrusted-intimate-id') {
      continue;
    }
    // Adult items need the signed-in user's confirmed 18+ consent (set server-side, never from the
    // request body), plus an exact recipient age of 21+ and a permitted partner relationship.
    if (
      intimateStatus === 'trusted-intimate' &&
      (preferences.adultOptIn !== true || !isIntimateRecipientEligible(preferences))
    ) {
      continue;
    }

    // Valentine's Day gate: explicit trusted romantic relevance is a hard requirement.
    // Interest, personality, relationship and scoring signals cannot substitute for it.

    let { score: interestScore, matchedInterests, aiHits, aiHasTerms = false, matchedAiTerms = [] } =
      computeStrictInterestScore(preferences, product, aiIntelligence);

    // In romantic mode, trusted romantic products may be recommended even when they do not
    // match a secondary interest. Interest matches still improve their score when present.
    // Ordinary products retain the existing strict-interest behaviour.
    // A product with no interest match is not returned by this function. It is kept as a fallback
    // candidate, and only if it also passes every remaining gate below.
    let interestFallbackOnly = false;
    if (matchedInterests.length === 0) {
      if (romanticMode && isTrustedRomantic(product)) {
        interestScore = 35;
      } else if (allowBroader && aiHits > 0) {
        // Broader mode admits a product into the strict results only when AI-supported terms match it.
        interestScore = Math.min(80, 50 + aiHits * 10);
      } else {
        // Everything else with no interest match is a fallback candidate, never a strict result.
        // Previously, broader mode with no AI signal at all fell through and returned the product as strict.
        interestFallbackOnly = true;
      }
    }

    // Option 2 (policy change): in romantic mode, an ordinary product is allowed only when it strictly matches
    // a selected interest. It is never classified as romantic, so it cannot enter any romantic section.
    if (romanticMode && !isTrustedRomantic(product) && matchedInterests.length === 0) {
      continue;
    }

    const context = computeGiftingContext(product, preferences, matchedInterests);

    if (relationshipIntents.length > 0 && context.relationshipScore < 40) {
      continue;
    }
    if (occasionIntents.length > 0 && context.occasionScore < 40) {
      continue;
    }
    if (context.contextScore < MIN_CONTEXT_RELEVANCE_SCORE) {
      continue;
    }

    const personalityScore = computePersonalityScore(preferences.personality, product);
    const budgetScore = computeBudgetScore(
      product.price,
      product.priceStatus,
      preferences.minBudget,
      preferences.maxBudget
    );

    if (interestFallbackOnly) {
      // Intimate products are never fallback candidates: without an interest match, the adult
      // eligibility conditions (romantic intent, Valentine's Day or Experiences and Activities) are unmet.
      if (intimateStatus === 'not-intimate') {
        fallbackCandidates.push({ product, context, personalityScore, budgetScore });
      }
      continue;
    }

    const rawFinal =
      0.35 * interestScore +
      0.15 * personalityScore +
      0.4 * context.contextScore +
      0.1 * budgetScore;

    const matchScore = Math.round(Math.max(0, Math.min(100, rawFinal)));
    const softGenderSignal = computeSoftGenderSignal(product, preferences.gender);

    const scoreBreakdown = {
      interest: interestScore,
      personality: personalityScore,
      context: context.contextScore,
      budget: budgetScore,
    };

    scored.push({
      ...product,
      matchedInterests,
      primaryInterest: matchedInterests[0] || product.category,
      matchScore,
      scoreBreakdown,
      giftingIntentTags: context.productIntents,
      matchedGiftingIntents: context.matchedIntents,
      matchExplanation: buildMatchExplanation(product, preferences, matchedInterests, context, matchedAiTerms),
      _contextScore: context.contextScore,
      _softGender: softGenderSignal,
      _aiHits: aiHits,
      _matchedAiTerms: matchedAiTerms,
    });
  }

  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (b._contextScore !== a._contextScore) return b._contextScore - a._contextScore;
    if (b._aiHits !== a._aiHits) return b._aiHits - a._aiHits;
    if (b._softGender !== a._softGender) return b._softGender - a._softGender;
    return (b.scoreBreakdown.interest || 0) - (a.scoreBreakdown.interest || 0);
  });

  const ranked = scored.map(({ _contextScore, _softGender, _aiHits, _matchedAiTerms, ...clean }) => clean);
  // Non-enumerable so array equality checks and JSON output are unchanged.
  Object.defineProperty(ranked, 'ageExcludedByInterest', {
    value: ageExcludedByInterest,
    enumerable: false,
  });
  Object.defineProperty(ranked, 'fallbackCandidates', {
    value: fallbackCandidates,
    enumerable: false,
  });
  return ranked;
}

function ageEmptyReason(scoredProducts, interest) {
  const count = scoredProducts?.ageExcludedByInterest?.[interest] || 0;
  if (count === 0) return null;
  return `Some "${interest}" gifts were hidden because their age suitability is not verified for this age group. Try selecting an exact age, or a different age group.`;
}

export const ROMANTIC_PICKS_LABEL = 'Romantic picks';

/** Romantic mode: Valentine's Day, or romantic gifting intent explicitly selected. */
export function isRomanticMode(preferences) {
  return isValentinesDayOccasion(preferences?.occasion) || preferences?.romanticIntent === true;
}

/**
 * Groups scored recommendations by each selected interest (aiming for up to 6 per interest)
 * while deduplicating products across interest sections so each card appears once.
 */
export function groupRecommendationsByInterest(scoredProducts, preferences, maxPerInterest = 6) {
  const selectedInterests = preferences.interests || [];
  const usedIds = new Set();

  // Order interests with fewest matching candidates first so shared items help sparse interests too
  const interestCandidates = selectedInterests.map((interest) => {
    const candidates = scoredProducts.filter(
      (item) =>
        (item.matchedInterests || []).includes(interest) ||
        matchProductToSingleInterest(item, interest, preferences.subInterests) > 0
    );
    return { interest, candidates };
  });

  const sortedOrder = [...interestCandidates].sort(
    (a, b) => a.candidates.length - b.candidates.length
  );

  const groupedMap = new Map();

  const minB = Number(preferences.minBudget ?? 0);
  const maxB = Math.max(minB + 1, Number(preferences.maxBudget ?? 10000));
  const span = maxB - minB;
  const getPriceTier = (price) => {
    if (typeof price !== 'number') return 'mid';
    if (price <= minB + span * 0.35) return 'budget';
    if (price <= minB + span * 0.7) return 'mid';
    return 'premium';
  };

  for (const { interest, candidates } of sortedOrder) {
    const picked = [];
    const merchantCounts = new Map();
    const tierCounts = new Map();

    // First pass: prefer diverse merchants (max 2 per merchant) and price-tier spread (max 3 per tier)
    for (const item of candidates) {
      if (usedIds.has(item.id)) continue;
      const mKey = String(item.merchant || '').trim().toLowerCase();
      const tier = getPriceTier(item.price);
      if (mKey && (merchantCounts.get(mKey) || 0) >= 2) continue;
      if ((tierCounts.get(tier) || 0) >= 3) continue;
      picked.push({ ...item, primaryInterest: interest });
      usedIds.add(item.id);
      if (mKey) merchantCounts.set(mKey, (merchantCounts.get(mKey) || 0) + 1);
      tierCounts.set(tier, (tierCounts.get(tier) || 0) + 1);
      if (picked.length >= maxPerInterest) break;
    }

    // Second pass: fill remaining slots if fewer than maxPerInterest diverse items exist
    if (picked.length < maxPerInterest) {
      for (const item of candidates) {
        if (usedIds.has(item.id)) continue;
        picked.push({ ...item, primaryInterest: interest });
        usedIds.add(item.id);
        if (picked.length >= maxPerInterest) break;
      }
    }

    groupedMap.set(interest, picked);
  }

  // Return in user's original selected interest order
  const groups = selectedInterests.map((interest) => {
    const items = groupedMap.get(interest) || [];
    return {
      interest,
      items,
      count: items.length,
      emptyReason:
        items.length === 0
          ? ageEmptyReason(scoredProducts, interest) ?? `No verified products matched "${interest}" within ₹${preferences.minBudget.toLocaleString('en-IN')}–₹${preferences.maxBudget.toLocaleString('en-IN')}.`
          : null,
    };
  });

  return groups;
}

// ---------------------------------------------------------------------------------------------
// Transparent fallback for the case where strict interest matching returns nothing at all.
// ---------------------------------------------------------------------------------------------

export const FALLBACK_GROUP_LABEL = 'Closest verified alternatives';
export const FALLBACK_MAX_ITEMS = 6;

/**
 * Reviewed adjacency between the quiz's interest categories. Keys are lowercase quiz labels; values are the
 * display labels of related categories. A product is "adjacent" only when it genuinely matches one of these
 * related categories under the same strict rules used for selected interests.
 */
const ADJACENT_INTERESTS = {
  'technology and gadgets': ['Gaming', 'Music and Instruments', 'Photography', 'Movies and Entertainment'],
  gaming: ['Technology and Gadgets', 'Movies and Entertainment', 'Anime and Pop Culture', 'Experiences and Activities'],
  'movies and entertainment': ['Anime and Pop Culture', 'Gaming', 'Experiences and Activities', 'Music and Instruments'],
  'anime and pop culture': ['Movies and Entertainment', 'Gaming', 'Books and Literature', 'Art and Creativity'],
  'cars and automobiles': ['Technology and Gadgets', 'Travel and Adventure'],
  'fashion and accessories': ['Jewellery', 'Luxury and Lifestyle', 'Beauty and Skincare', 'Personalised Gifts'],
  'beauty and skincare': ['Makeup', 'Luxury and Lifestyle', 'Fashion and Accessories'],
  makeup: ['Beauty and Skincare', 'Fashion and Accessories', 'Jewellery'],
  jewellery: ['Fashion and Accessories', 'Luxury and Lifestyle', 'Personalised Gifts'],
  'luxury and lifestyle': ['Jewellery', 'Fashion and Accessories', 'Beauty and Skincare', 'Personalised Gifts', 'Coffee and Tea'],
  'books and literature': ['Stationery', 'Art and Creativity', 'Coffee and Tea', 'Personalised Gifts'],
  'art and creativity': ['Stationery', 'DIY and Crafts', 'Photography', 'Books and Literature'],
  'music and instruments': ['Technology and Gadgets', 'Movies and Entertainment'],
  photography: ['Personalised Gifts', 'Travel and Adventure', 'Art and Creativity', 'Technology and Gadgets'],
  stationery: ['Books and Literature', 'Art and Creativity', 'Personalised Gifts'],
  'diy and crafts': ['Art and Creativity', 'Stationery', 'Home Decor'],
  'personalised gifts': ['Jewellery', 'Photography', 'Stationery', 'Luxury and Lifestyle'],
  'fitness and sports': ['Travel and Adventure', 'Technology and Gadgets'],
  'travel and adventure': ['Photography', 'Fitness and Sports', 'Experiences and Activities'],
  'food and cooking': ['Coffee and Tea', 'Luxury and Lifestyle', 'Home Decor'],
  'coffee and tea': ['Food and Cooking', 'Luxury and Lifestyle', 'Home Decor'],
  'home decor': ['Gardening and Nature', 'DIY and Crafts', 'Luxury and Lifestyle', 'Personalised Gifts'],
  'gardening and nature': ['Home Decor', 'Food and Cooking'],
  pets: ['Gardening and Nature', 'Personalised Gifts'],
  'experiences and activities': ['Gaming', 'Travel and Adventure', 'Photography', 'Movies and Entertainment'],
};

function formatInrRange(preferences) {
  const min = Number(preferences.minBudget ?? 0).toLocaleString('en-IN');
  const max = Number(preferences.maxBudget ?? 0).toLocaleString('en-IN');
  return `₹${min}–₹${max}`;
}

function findAdjacentMatch(product, preferences) {
  const selected = new Set((preferences.interests || []).map((i) => String(i).trim().toLowerCase()));
  for (const interest of preferences.interests || []) {
    const related = ADJACENT_INTERESTS[String(interest).trim().toLowerCase()] || [];
    for (const adjacent of related) {
      // A category the user already selected would have matched strictly; never relabel it as "adjacent".
      if (selected.has(adjacent.toLowerCase())) continue;
      if (matchProductToSingleInterest(product, adjacent, preferences.subInterests) > 0) {
        return { relatedInterest: interest, adjacentCategory: adjacent };
      }
    }
  }
  return null;
}

function buildFallbackExplanation(product, preferences, context, adjacent) {
  const reasons = [];
  if (adjacent) {
    reasons.push(
      `Not a direct ${adjacent.relatedInterest} match, but a related ${adjacent.adjacentCategory} pick`
    );
  } else {
    reasons.push('Not matched to your selected interests');
  }
  if (context.matchedIntents.length > 0) {
    reasons.push(
      `fits your ${preferences.relationship} + ${preferences.occasion} context (gift style: ${context.matchedIntents.join(', ')})`
    );
  } else if (
    (product.occasionTags || []).some(
      (tag) => String(tag).toLowerCase() === String(preferences.occasion || '').toLowerCase()
    )
  ) {
    reasons.push(`tagged for ${preferences.occasion}`);
  }
  if (typeof product.price === 'number' && product.price <= preferences.maxBudget) {
    reasons.push(
      product.price >= preferences.minBudget
        ? `fits ${formatInrRange(preferences)}`
        : `under your ₹${preferences.maxBudget.toLocaleString('en-IN')} budget`
    );
  }
  const [first, ...rest] = reasons;
  return rest.length > 0 ? `${first}, ${rest.join(', ')}.` : `${first}.`;
}

/**
 * Builds a clearly labelled fallback when strict interest matching returned no products.
 *
 * Only candidates that already passed every hard gate in scoreAndRankProducts are considered: merchant URL,
 * availability, maximum budget, gender, age suitability, relationship compatibility, intimate and romantic
 * gates, and the relationship and occasion relevance thresholds. Intimate products are never candidates.
 *
 * On top of that, a fallback product must be either in a category adjacent to a selected interest, or show a
 * real occasion tag or personality match. Nothing is ever claimed to match an interest it does not match.
 *
 * Returns null when strict results exist or no candidate qualifies, so callers keep the existing empty state.
 */
export function buildInterestFallback(ranked, preferences, maxItems = FALLBACK_MAX_ITEMS) {
  if (!preferences?.allowBroaderSuggestions) return null;
  if (!Array.isArray(ranked) || ranked.length > 0) return null;
  const candidates = ranked.fallbackCandidates || [];
  if (candidates.length === 0) return null;

  const built = [];
  for (const { product, context, personalityScore, budgetScore } of candidates) {
    const adjacent = findAdjacentMatch(product, preferences);
    // A fallback must relate to a selected interest through a reviewed adjacent category. An occasion tag or a
    // personality match alone is not enough: that is how unrelated items (e.g. a couples photo album) got shown.
    if (!adjacent) continue;

    // The interest component is 0: a fallback product is never scored as an interest match.
    const rawFinal = 0.15 * personalityScore + 0.4 * context.contextScore + 0.1 * budgetScore;
    const matchScore = Math.round(Math.max(0, Math.min(100, rawFinal)));

    built.push({
      tier: adjacent ? 0 : 1,
      contextScore: context.contextScore,
      item: {
        ...product,
        matchedInterests: [],
        primaryInterest: product.category,
        matchScore,
        scoreBreakdown: {
          interest: 0,
          personality: personalityScore,
          context: context.contextScore,
          budget: budgetScore,
        },
        giftingIntentTags: context.productIntents,
        matchedGiftingIntents: context.matchedIntents,
        fallbackMatch: adjacent
          ? {
            kind: 'adjacent-interest',
            relatedInterest: adjacent.relatedInterest,
            adjacentCategory: adjacent.adjacentCategory,
          }
          : { kind: 'occasion-relationship' },
        matchExplanation: buildFallbackExplanation(product, preferences, context, adjacent),
      },
    });
  }

  if (built.length === 0) return null;

  built.sort(
    (a, b) =>
      a.tier - b.tier ||
      b.item.matchScore - a.item.matchScore ||
      b.contextScore - a.contextScore ||
      String(a.item.id).localeCompare(String(b.item.id))
  );

  const recommendations = built.slice(0, maxItems).map(({ item }) => item);
  const interestList = (preferences.interests || []).map((i) => `"${i}"`).join(', ');
  const note =
    `No verified products matched ${interestList} within ${formatInrRange(preferences)} for this recipient. ` +
    `These are the closest verified, age-appropriate alternatives that fit your ${preferences.relationship} + ${preferences.occasion} context. ` +
    'They are not direct matches for your selected interests.';

  return {
    recommendations,
    groupedRecommendations: [
      {
        interest: FALLBACK_GROUP_LABEL,
        kind: 'fallback',
        items: recommendations,
        count: recommendations.length,
        emptyReason: null,
        note,
      },
    ],
  };
}

/**
 * Production ranking path: strict interest matching first, and only when that returns nothing at all,
 * the labelled fallback. Strict results are never mixed with fallback products.
 */
/**
 * Nearby categories (from the reviewed adjacency map) that have at least one product within the user's budget.
 * Only categories the user did not already select are suggested. Used to tell the user where to look
 * when one of their interests has no matches.
 */
export function suggestNearbyInterests(products, interest, preferences, limit = 3) {
  const related = ADJACENT_INTERESTS[String(interest).trim().toLowerCase()] || [];
  const selected = new Set((preferences.interests || []).map((i) => String(i).trim().toLowerCase()));
  const suggestions = [];
  for (const category of related) {
    if (suggestions.length >= limit) break;
    if (selected.has(category.toLowerCase())) continue;
    const hasProduct = products.some(
      (p) =>
        typeof p.price === 'number' &&
        p.price >= preferences.minBudget &&
        p.price <= preferences.maxBudget &&
        matchProductToSingleInterest(p, category, []) > 0
    );
    if (hasProduct) suggestions.push(category);
  }
  return suggestions;
}

export function rankRecommendationsWithFallback(
  products,
  preferences,
  aiIntelligence = { keywords: [] },
  maxPerInterest = 6
) {
  const strict = scoreAndRankProducts(products, preferences, aiIntelligence);
  const fallback = buildInterestFallback(strict, preferences);
  const grouped = fallback
    ? fallback.groupedRecommendations
    : groupRecommendationsByInterest(strict, preferences, maxPerInterest);
  const groupedWithSuggestions = grouped.map((group) =>
    group.items.length === 0 && group.kind !== 'fallback'
      ? { ...group, suggestedInterests: suggestNearbyInterests(products, group.interest, preferences) }
      : group
  );
  return {
    recommendations: fallback ? fallback.recommendations : strict,
    groupedRecommendations: groupedWithSuggestions,
    fallbackUsed: Boolean(fallback),
  };
}