import {
  isProductAvailable,
  isValidMerchantUrl,
  isWithinMaxBudget,
} from '../products/productNormalizer.js';

/**
 * Custom Weighted Gift Matching Engine
 *
 * Formula (preserved):
 * Final Score = (0.40 * Interest Match) + (0.25 * Personality Match)
 *             + (0.20 * Occasion Match) + (0.15 * Budget Match)
 *
 * Strict interest validation:
 * Every returned product MUST genuinely match at least one selected interest
 * (unless allowBroaderSuggestions is explicitly enabled).
 * Unrelated products are never returned just to pad results.
 */

const AGE_GROUP_RANGES = {
  kids: [3, 12],
  teens: [13, 19],
  young_adults: [20, 30],
  adults: [31, 59],
  seniors: [60, 100],
};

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
    domainTerms: ['demon slayer', 'manga', 'anime', 'dualsense', 'ps5'],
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

function normalizeTokens(values = []) {
  return values.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
}

/**
 * Checks strictly whether a product matches a specific user-selected interest.
 * Returns a match strength: 1.0 (direct canonical match), 0.75 (strict domain keyword match), or 0 (no match).
 */
export function matchProductToSingleInterest(product, rawInterest, subInterests = []) {
  const token = String(rawInterest || '').trim().toLowerCase();
  if (!token) return 0;

  const productInterests = normalizeTokens(product.interests || []);
  const textBlob = `${product.title} ${product.description} ${product.category}`.toLowerCase();
  const entry = STRICT_INTEREST_MAP[token];

  if (entry) {
    if (entry.canonical.some((c) => productInterests.includes(c))) {
      return 1;
    }
    const domainHits = entry.domainTerms.filter((term) => textBlob.includes(term)).length;
    if (domainHits > 0) {
      return 0.75;
    }
    return 0;
  }

  // Unknown/custom interest: require exact tag or exact phrase in product metadata
  if (productInterests.includes(token)) return 1;
  if (textBlob.includes(token)) return 0.75;

  // Also check subInterests if relevant
  const subMatch = normalizeTokens(subInterests).some((sub) => textBlob.includes(sub));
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

  const matchedKeywords = uniqueKeywords.filter((kw) => kw.length >= 3 && textBlob.includes(kw));
  const matchedTypes = uniqueTypes.filter((pt) => pt.length >= 3 && textBlob.includes(pt));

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
    textBlob.includes(sub)
  ).length;
  if (subHits > 0) {
    score = Math.min(100, score + Math.min(12, subHits * 6));
  }

  // Meaningful boost from Gemini keywords & productTypes (up to +18 points on 40%-weighted interest score)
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

const ROMANTIC_GIFT_CUE_REGEX =
  /\b(?:gift ?set|gift ?box|hamper|fragrance|perfume|parfum|cologne|eau de|watch|wrist ?watch|chronograph|bracelet|ring|chain|pendant|projector|instant camera|instax|polaroid|candle|lamp|date ?night|couple|keepsake|personalised|personalized|chocolate|luxury|signature)\b/i;

function isUtilitarianGift(product) {
  const title = String(product?.title || '');
  return UTILITARIAN_GIFT_REGEX.test(title) && !GIFT_SET_PACK_REGEX.test(title);
}

function computeRomanticFitScore(product) {
  const productTraits = new Set(normalizeTokens(product?.personalityTags || []));
  const occasionTags = normalizeTokens(product?.occasionTags || []);
  const text = `${product?.title || ''} ${product?.description || ''}`.toLowerCase();

  let score = 35;
  if (productTraits.has('romantic')) score += 40;
  if (productTraits.has('sentimental')) score += 25;
  if (
    productTraits.has('luxury-loving') ||
    productTraits.has('stylish') ||
    productTraits.has('creative') ||
    productTraits.has('experience-seeker')
  ) {
    score += 15;
  }
  if (occasionTags.includes("valentine's day") || occasionTags.includes('anniversary')) {
    score += 15;
  }
  if (ROMANTIC_GIFT_CUE_REGEX.test(text)) {
    score += 20;
  }
  if (isUtilitarianGift(product)) {
    score -= 55;
  }

  return Math.max(0, Math.min(100, score));
}

function computePersonalityScore(userPersonalities = [], product, relationship) {
  const targetTokens = normalizeTokens(userPersonalities);
  const productTraits = new Set(normalizeTokens(product.personalityTags || []));
  const relKey = String(relationship || '').trim().toLowerCase();
  const relProfile = RELATIONSHIP_PROFILE_MAP[relKey];
  const isRomanticPartner = ROMANTIC_PARTNER_RELATIONSHIPS.has(relKey);
  const relationshipAffinity = relProfile ? computeRelationshipAffinity(product, relationship) : 0;

  if (targetTokens.length === 0) {
    if (isRomanticPartner) {
      const romanticFit = computeRomanticFitScore(product);
      return Math.round(Math.max(0, Math.min(100, (relationshipAffinity || 40) * 0.4 + romanticFit * 0.6)));
    }
    return relProfile ? Math.round(relationshipAffinity * 0.6) : 0;
  }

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

  const traitScore = Math.min(100, (matchedUnits / targetTokens.length) * 100);

  if (isRomanticPartner) {
    const romanticFit = computeRomanticFitScore(product);
    const blended = traitScore * 0.4 + relationshipAffinity * 0.22 + romanticFit * 0.38;
    return Math.round(Math.max(0, Math.min(100, blended)));
  }

  // Blend relationship appropriateness into the 25% Personality & Recipient-Fit component
  const blended = relProfile ? traitScore * 0.72 + relationshipAffinity * 0.28 : traitScore;

  return Math.round(Math.max(0, Math.min(100, blended)));
}

function computeOccasionScore(occasion, product) {
  const target = String(occasion || '').trim().toLowerCase();
  const tags = normalizeTokens(product.occasionTags || []);
  if (!target) return 0;
  if (tags.includes(target)) return 100;
  if (tags.some((t) => t.includes(target) || target.includes(t))) return 75;
  return 0;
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

function isAgeAppropriate(product, preferences) {
  const [groupMin, groupMax] = AGE_GROUP_RANGES[preferences.ageGroup] || [13, 99];
  const targetMin = preferences.age ?? groupMin;
  const targetMax = preferences.age ?? groupMax;
  const prodMin = product.minAge ?? 0;
  const prodMax = product.maxAge ?? 120;

  return targetMax >= prodMin && targetMin <= prodMax;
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

function hasValentinePartnerFit(product, preferences) {
  const occasion = String(preferences.occasion || '').trim().toLowerCase();
  const relationship = String(preferences.relationship || '').trim().toLowerCase();
  const romanticRelationships = new Set([
    'partner',
    'girlfriend',
    'boyfriend',
    'wife',
    'husband',
    'fiancé / fiancée',
  ]);

  if (occasion !== "valentine's day" || !romanticRelationships.has(relationship)) {
    return true;
  }

  const occasionTags = normalizeTokens(product.occasionTags || []);
  const occasionFits = occasionTags.some((tag) => tag === "valentine's day" || tag === 'anniversary');
  const relationshipFits = computeRelationshipAffinity(product, preferences.relationship) >= 80;
  return occasionFits && relationshipFits;
}

function buildMatchExplanation(product, preferences, matchedInterests, relationshipAffinity) {
  const reasons = [];

  if (matchedInterests.length > 0) {
    reasons.push(`Matches ${matchedInterests.slice(0, 3).join(' & ')}`);
  }

  const productTraits = new Set(normalizeTokens(product.personalityTags || []));
  const matchedPersonality = (preferences.personality || []).filter((raw) => {
    const t = raw.trim().toLowerCase();
    const aliases = PERSONALITY_TRAIT_MAP[t] || [t];
    return productTraits.has(t) || aliases.some((a) => productTraits.has(a));
  });
  if (matchedPersonality.length > 0) {
    reasons.push(`suits a ${matchedPersonality.slice(0, 2).join(', ')} personality`);
  }

  const matchedOccasion = (product.occasionTags || []).find(
    (occ) => occ.toLowerCase() === preferences.occasion.toLowerCase()
  );
  if (matchedOccasion) {
    reasons.push(`great for ${matchedOccasion}`);
  }

  if (relationshipAffinity >= 80 && preferences.relationship && preferences.relationship !== 'Other') {
    reasons.push(`thoughtful fit for your ${preferences.relationship}`);
  }

  if (product.price !== null && product.price <= preferences.maxBudget) {
    if (product.price >= preferences.minBudget) {
      reasons.push(
        `fits ₹${preferences.minBudget.toLocaleString('en-IN')}–₹${preferences.maxBudget.toLocaleString('en-IN')}`
      );
    } else {
      reasons.push(`under your ₹${preferences.maxBudget.toLocaleString('en-IN')} budget`);
    }
  }

  if (reasons.length === 0) {
    return `Aligned with your ${preferences.occasion} budget and recipient profile.`;
  }

  const first = reasons[0];
  const rest = reasons.slice(1);
  return rest.length > 0 ? `${first}, ${rest.join(', ')}.` : `${first}.`;
}

export function scoreAndRankProducts(products, preferences, aiIntelligence = { keywords: [] }) {
  const scored = [];
  const allowBroader = Boolean(preferences.allowBroaderSuggestions);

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

    if (!hasValentinePartnerFit(product, preferences)) {
      continue;
    }

    if (!isAgeAppropriate(product, preferences)) {
      continue;
    }

    let { score: interestScore, matchedInterests, aiHits, aiHasTerms = false, matchedAiTerms = [] } =
      computeStrictInterestScore(preferences, product, aiIntelligence);

    // STRICT INTEREST VALIDATION: Reject unrelated products unless allowBroaderSuggestions is true AND AI/category relevance exists
    if (matchedInterests.length === 0) {
      if (!allowBroader) {
        continue;
      }
      if (aiHits > 0) {
        interestScore = Math.min(80, 50 + aiHits * 10);
      } else if (aiHasTerms) {
        continue;
      }
    }

    const personalityScore = computePersonalityScore(
      preferences.personality,
      product,
      preferences.relationship
    );
    const occasionScore = computeOccasionScore(preferences.occasion, product);
    const budgetScore = computeBudgetScore(
      product.price,
      product.priceStatus,
      preferences.minBudget,
      preferences.maxBudget
    );

    const rawFinal =
      0.4 * interestScore +
      0.25 * personalityScore +
      0.2 * occasionScore +
      0.15 * budgetScore;

    const matchScore = Math.round(Math.max(0, Math.min(100, rawFinal)));
    const relationshipAffinity = computeRelationshipAffinity(product, preferences.relationship);
    const softGenderSignal = computeSoftGenderSignal(product, preferences.gender);
    const relKey = String(preferences.relationship || '').trim().toLowerCase();
    const romanticFit = ROMANTIC_PARTNER_RELATIONSHIPS.has(relKey) ? computeRomanticFitScore(product) : 0;

    const scoreBreakdown = {
      interest: interestScore,
      personality: personalityScore,
      occasion: occasionScore,
      budget: budgetScore,
    };

    scored.push({
      ...product,
      matchedInterests,
      primaryInterest: matchedInterests[0] || product.category,
      matchScore,
      scoreBreakdown,
      matchExplanation: buildMatchExplanation(
        product,
        preferences,
        matchedInterests,
        relationshipAffinity
      ),
      _relAffinity: relationshipAffinity,
      _romanticFit: romanticFit,
      _softGender: softGenderSignal,
      _aiHits: aiHits,
      _matchedAiTerms: matchedAiTerms,
    });
  }

  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (b._aiHits !== a._aiHits) return b._aiHits - a._aiHits;
    if (b._romanticFit !== a._romanticFit) return b._romanticFit - a._romanticFit;
    if (b._relAffinity !== a._relAffinity) return b._relAffinity - a._relAffinity;
    if (b._softGender !== a._softGender) return b._softGender - a._softGender;
    return (b.scoreBreakdown.interest || 0) - (a.scoreBreakdown.interest || 0);
  });

  return scored.map(({ _relAffinity, _romanticFit, _softGender, _aiHits, _matchedAiTerms, ...clean }) => clean);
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

  for (const { interest, candidates } of sortedOrder) {
    const picked = [];
    for (const item of candidates) {
      if (usedIds.has(item.id)) continue;
      picked.push({ ...item, primaryInterest: interest });
      usedIds.add(item.id);
      if (picked.length >= maxPerInterest) break;
    }
    groupedMap.set(interest, picked);
  }

  // Return in user's original selected interest order
  return selectedInterests.map((interest) => {
    const items = groupedMap.get(interest) || [];
    return {
      interest,
      items,
      count: items.length,
      emptyReason:
        items.length === 0
          ? `No verified products matched "${interest}" within ₹${preferences.minBudget.toLocaleString('en-IN')}–₹${preferences.maxBudget.toLocaleString('en-IN')}.`
          : null,
    };
  });
}
