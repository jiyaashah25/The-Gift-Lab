import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAiKeywordRelevance,
  groupRecommendationsByInterest,
  matchProductToSingleInterest,
  scoreAndRankProducts,
} from '../src/services/matching/matchingEngine.js';
import { deriveGiftingIntentTags } from '../src/services/matching/giftingIntent.js';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import { isTrustedRomantic } from '../src/services/products/trustedGiftClassifications.js';
import {
  TRUSTED_GIFT_CLASSIFICATIONS,
  classificationForProduct,
} from '../src/services/products/trustedGiftClassifications.js'; import { recommendRequestSchema } from '../src/models/schemas.js';

function makeContextCandidate(id, title, interest, overrides = {}) {
  return {
    id,
    title,
    description: title,
    category: interest,
    interests: [interest],
    genderTags: [],
    personalityTags: [],
    occasionTags: [],
    relationshipTags: [],
    giftingIntentTags: [],
    minAge: 18,
    maxAge: 80,
    price: 1000,
    priceStatus: 'verified',
    currency: 'INR',
    imageUrl: '/assets/gifts/placeholder.svg',
    productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
    merchant: 'Amazon',
    availability: 'in_stock',
    ...overrides,
  };
}

test('interest and AI keyword matching do not treat substrings as whole product terms', () => {
  const scrapbook = makeContextCandidate(
    'scrapbook-film',
    'Instant Film Pack',
    'Photography',
    { description: 'Photo prints for scrapbooks and albums.' }
  );
  const actualBook = makeContextCandidate(
    'paperback-book',
    'Paperback Book',
    'Books and Literature',
    { description: 'A paperback book for readers.', interests: [] }
  );

  assert.equal(matchProductToSingleInterest(scrapbook, 'Books and Literature'), 0);
  assert.equal(
    computeAiKeywordRelevance(scrapbook, { keywords: ['book'] }).hitCount,
    0
  );
  assert.equal(matchProductToSingleInterest(actualBook, 'Books and Literature'), 0.75);
});

test('Anime matching excludes gaming-only PS5 products while retaining genuine manga', () => {
  const sonyController = CURATED_CATALOGUE.find(
    (product) => product.id === 'curated-sony-dualsense'
  );
  const demonSlayerManga = CURATED_CATALOGUE.find(
    (product) => product.id === 'curated-demon-slayer-vol1'
  );

  assert.ok(sonyController, 'Sony DualSense product must exist in the catalogue');
  assert.ok(demonSlayerManga, 'Demon Slayer manga must exist in the catalogue');

  assert.equal(
    matchProductToSingleInterest(sonyController, 'Anime and Pop Culture'),
    0
  );
  assert.equal(
    matchProductToSingleInterest(sonyController, 'Gaming'),
    1
  );
  assert.equal(
    matchProductToSingleInterest(demonSlayerManga, 'Anime and Pop Culture'),
    1
  );
});

test('gifting intents require product-specific evidence instead of incidental words or broad interests', () => {
  const smartwatch = deriveGiftingIntentTags({
    title: 'Bluetooth Smartwatch',
    description: 'Heart-rate tracking and a memory-foam strap.',
    category: 'Wearables',
    interests: ['Jewellery'],
    personalityTags: ['Trendy'],
  });
  const makeupDuo = deriveGiftingIntentTags({
    title: 'Lipstick Duo Gift Kit',
    category: 'Makeup',
  });
  const personalizedNecklace = deriveGiftingIntentTags({
    title: 'Personalized Engraved Necklace',
    category: 'Jewellery',
  });
  const personalizedPetDiner = deriveGiftingIntentTags({
    title: 'HUFT Personalised Bone Buddy Diner For Dog',
    description: "A diner with your dog's name added in acrylic lettering.",
    category: 'Pet Care',
  });
  const petCollar = deriveGiftingIntentTags({
    title: 'HUFT Personalised Xplorers Dog Collar',
    description: 'If you and your pet love going on adventures, this collar is made for walks.',
    category: 'Pet Care',
  });

  assert.equal(smartwatch.includes('romantic'), false);
  assert.equal(smartwatch.includes('sentimental'), false);
  assert.equal(smartwatch.includes('fun'), false);
  assert.equal(smartwatch.includes('meaningful jewellery'), false);
  assert.equal(makeupDuo.includes('couple gifts'), false);
  assert.ok(personalizedNecklace.includes('personalized'));
  assert.ok(personalizedNecklace.includes('sentimental'));
  assert.ok(personalizedNecklace.includes('meaningful jewellery'));
  assert.ok(personalizedPetDiner.includes('personalized'));
  assert.equal(personalizedPetDiner.includes('keepsakes'), false);
  assert.equal(personalizedPetDiner.includes('romantic'), false);
  assert.equal(petCollar.includes('romantic'), false);

  const genericWatch = deriveGiftingIntentTags(
    CURATED_CATALOGUE.find((product) => product.id === 'curated-casio-vintage-a158wa')
  );
  assert.equal(genericWatch.includes('romantic'), false);
  assert.equal(genericWatch.includes('sentimental'), false);
  assert.equal(genericWatch.includes('meaningful jewellery'), false);
});

test('1. One selected interest returns relevant products only', () => {
  const results = scoreAndRankProducts(
    CURATED_CATALOGUE,
    {
      ageGroup: 'young_adults',
      interests: ['Photography'],
      personality: ['Creative', 'Artistic'],
      relationship: 'Best Friend',
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 12000,
    },
    { keywords: ['instant camera', 'tripod'] }
  );

  assert.ok(results.length >= 4, `Expected at least 4 Photography options, got ${results.length}`);
  for (const item of results) {
    assert.ok(
      item.matchedInterests.includes('Photography'),
      `Expected Photography match, got ${item.title} (${item.category})`
    );
  }
});
test('2 & 5. Multiple selected interests enforce strict filtering (no unrelated categories)', () => {
  const selected = ['Gaming', 'Technology and Gadgets', 'Photography'];
  const results = scoreAndRankProducts(
    CURATED_CATALOGUE,
    {
      ageGroup: 'young_adults',
      interests: selected,
      personality: ['Gamer', 'Tech-savvy', 'Creative'],
      relationship: 'Brother',
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 15000,
    },
    { keywords: ['gaming mouse', 'mechanical keyboard', 'headphones', 'instant camera'] }
  );

  assert.ok(results.length >= 10);

  const forbiddenIds = new Set([
    'curated-philips-airfryer',
    'curated-ugaoo-peace-lily',
    'curated-boldfit-yoga-mat',
    'curated-minimalist-skincare-kit',
    'curated-huft-dog-toy',
    'curated-lakme-lipstick-kit',
  ]);

  for (const item of results) {
    assert.equal(
      forbiddenIds.has(item.id),
      false,
      `Unrelated product ${item.title} leaked into Gaming/Tech/Photography results`
    );
    assert.ok(
      item.matchedInterests.some((m) => selected.includes(m)),
      `Item ${item.title} has no selected interest match`
    );
  }
});

test('3. Different relationship selections influence ranking and tie-breaks', () => {
  const basePrefs = {
    ageGroup: 'adults',
    interests: ['Coffee and Tea', 'Stationery', 'Jewellery'],
    personality: ['Minimalist', 'Sentimental'],
    occasion: 'Birthday',
    minBudget: 400,
    maxBudget: 2500,
  };

  const forBoss = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...basePrefs,
    relationship: 'Boss',
  });
  const forGirlfriend = scoreAndRankProducts(CURATED_CATALOGUE, {
    ...basePrefs,
    relationship: 'Girlfriend',
  });

  assert.ok(forBoss.length > 0 && forGirlfriend.length > 0);
  // The pendant is explicitly tagged for Girlfriend (and not Boss), so an explicit recipient mismatch excludes it for Boss.
  const gfPendantRank = forGirlfriend.findIndex((i) => i.id === 'curated-giva-silver-pendant');
  const bossPendantRank = forBoss.findIndex((i) => i.id === 'curated-giva-silver-pendant');
  assert.ok(gfPendantRank >= 0, 'Girlfriend should receive the pendant');
  assert.equal(bossPendantRank, -1, 'Boss must not receive a product explicitly tagged for other recipients');
  assert.ok(
    forBoss[0].id === 'curated-parker-jotter' ||
    forBoss[0].id === 'curated-instacuppa-french-press' ||
    forBoss[0].id === 'curated-vahdam-tea-box'
  );
});

test('Non-romantic relationship selections prioritize products tagged for that recipient', () => {
  const nonRomanticRelationships = [
    'Mother',
    'Father',
    'Parent',
    'Sister',
    'Brother',
    'Sibling',
    'Best Friend',
    'Close Friend',
    'Friend',
    'Female Friend',
    'Male Friend',
    'Cousin',
    'Female Cousin',
    'Male Cousin',
    'Daughter',
    'Son',
    'Grandmother',
    'Grandfather',
    'Aunt',
    'Uncle',
    'Niece',
    'Nephew',
    'Colleague',
    'Boss',
    'Mentor',
    'Teacher',
    'Mentor / Teacher',
    'Classmate',
    'Roommate',
  ];

  for (const relationship of nonRomanticRelationships) {
    const results = scoreAndRankProducts(
      [
        {
          id: 'relationship-specific',
          title: 'Photography Gift',
          description: 'A practical photography gift.',
          category: 'Photography',
          interests: ['Photography'],
          personalityTags: [],
          occasionTags: ['Birthday'],
          relationshipTags: [relationship],
          minAge: 10,
          maxAge: 80,
          price: 1000,
          priceStatus: 'verified',
          currency: 'INR',
          imageUrl: '/assets/gifts/photography.svg',
          productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
          merchant: 'Amazon',
        },
        {
          id: 'unrelated-relationship',
          title: 'Photography Gift',
          description: 'A practical photography gift.',
          category: 'Photography',
          interests: ['Photography'],
          personalityTags: [],
          occasionTags: ['Birthday'],
          relationshipTags: ['Unrelated Relationship'],
          minAge: 10,
          maxAge: 80,
          price: 1000,
          priceStatus: 'verified',
          currency: 'INR',
          imageUrl: '/assets/gifts/photography.svg',
          productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
          merchant: 'Amazon',
        },
      ],
      {
        ageGroup: 'adults',
        gender: 'Other',
        interests: ['Photography'],
        personality: [],
        relationship,
        occasion: 'Birthday',
        minBudget: 500,
        maxBudget: 2000,
      }
    );

    assert.equal(
      results[0]?.id,
      'relationship-specific',
      `Expected a product tagged for ${relationship} to rank above an unrelated product`
    );
  }
});

test('Relationship and occasion scenarios rank products with matching contextual metadata', () => {
  const scenarios = [
    {
      relationship: 'Husband',
      occasion: 'Wedding',
      interest: 'Books and Literature',
      personality: 'Minimalist',
      subInterests: ['Keepsake Book'],
      title: 'Minimalist Personalized Wedding Keepsake Book',
      relationshipTags: ['Husband'],
      occasionTags: ['Wedding'],
      personalityTags: ['Minimalist', 'Sentimental'],
    },
    {
      relationship: 'Boyfriend',
      occasion: 'Birthday',
      interest: 'Music and Instruments',
      personality: 'Creative',
      title: 'Custom Creative Music Record Art for Boyfriend',
      relationshipTags: ['Boyfriend'],
      occasionTags: ['Birthday'],
      personalityTags: ['Creative'],
    },
    {
      relationship: 'Wife',
      occasion: 'Anniversary',
      interest: 'Art and Creativity',
      personality: 'Sentimental',
      title: 'Custom Sentimental Couple Portrait Canvas',
      relationshipTags: ['Wife'],
      occasionTags: ['Anniversary'],
      personalityTags: ['Sentimental', 'Creative'],
    },
    {
      relationship: 'Best Friend',
      occasion: 'Birthday',
      interest: 'Fashion and Accessories',
      personality: 'Trendy',
      title: 'Playful Trendy Fashion Accessory for Best Friend',
      relationshipTags: ['Best Friend'],
      occasionTags: ['Birthday'],
      personalityTags: ['Trendy', 'Playful'],
    },
    {
      relationship: 'Father',
      occasion: "Father's Day",
      interest: 'Technology and Gadgets',
      personality: 'Practical',
      title: "Practical Smartwatch for Father's Day",
      relationshipTags: ['Father'],
      occasionTags: ["Father's Day"],
      personalityTags: ['Practical'],
    },
  ];

  for (const [index, scenario] of scenarios.entries()) {
    const tailored = makeContextCandidate(
      `context-fit-${index}`,
      scenario.title,
      scenario.interest,
      {
        relationshipTags: scenario.relationshipTags,
        occasionTags: scenario.occasionTags,
        personalityTags: scenario.personalityTags,
      }
    );
    const generic = makeContextCandidate(
      `interest-only-${index}`,
      `Generic ${scenario.interest} product`,
      scenario.interest,
      { personalityTags: [scenario.personality] }
    );

    const [best] = scoreAndRankProducts(
      [generic, tailored],
      {
        ageGroup: 'adults',
        age: 35,
        gender: 'Other',
        interests: [scenario.interest],
        subInterests: scenario.subInterests || [],
        personality: [scenario.personality],
        relationship: scenario.relationship,
        occasion: scenario.occasion,
        minBudget: 500,
        maxBudget: 3000,
      }
    );

    assert.equal(best?.id, tailored.id, `${scenario.relationship} + ${scenario.occasion}`);
    assert.deepEqual(best.matchedInterests, [scenario.interest]);
    assert.ok(best.matchedGiftingIntents.length > 0);
    assert.ok(
      best.matchExplanation.includes(`${scenario.relationship} + ${scenario.occasion}`),
      best.matchExplanation
    );
    assert.ok(best.scoreBreakdown.context >= 35);
  }
});

test('Changing only relationship or occasion changes contextual ranking', () => {
  const relationshipCandidates = [
    makeContextCandidate('romantic-birthday-book', 'Personalized Birthday Book', 'Books and Literature', {
      relationshipTags: ['Husband'],
      occasionTags: ['Birthday'],
      personalityTags: ['Creative'],
      giftingIntentTags: ['personalized'],
    }),
    makeContextCandidate('friend-birthday-book', 'Playful Birthday Book', 'Books and Literature', {
      relationshipTags: ['Best Friend'],
      occasionTags: ['Birthday'],
      personalityTags: ['Creative', 'Playful'],
      giftingIntentTags: ['fun'],
    }),
  ];
  const occasionCandidates = [
    makeContextCandidate('husband-wedding-book', 'Sentimental Wedding Keepsake Book', 'Books and Literature', {
      relationshipTags: ['Husband'],
      occasionTags: ['Wedding'],
      personalityTags: ['Creative', 'Sentimental'],
      giftingIntentTags: ['romantic', 'sentimental', 'couple gifts', 'keepsakes'],
    }),
    makeContextCandidate('husband-birthday-book', 'Playful Birthday Book', 'Books and Literature', {
      relationshipTags: ['Husband'],
      occasionTags: ['Birthday'],
      personalityTags: ['Creative', 'Playful'],
      giftingIntentTags: ['fun'],
    }),
  ];
  const basePreferences = {
    ageGroup: 'adults',
    gender: 'Other',
    interests: ['Books and Literature'],
    personality: ['Creative'],
    minBudget: 500,
    maxBudget: 3000,
  };
  const relationshipTopId = (relationship) =>
    scoreAndRankProducts(relationshipCandidates, {
      ...basePreferences,
      relationship,
      occasion: 'Birthday',
    })[0]?.id;
  const occasionTopId = (occasion) =>
    scoreAndRankProducts(occasionCandidates, {
      ...basePreferences,
      relationship: 'Husband',
      occasion,
    })[0]?.id;

  assert.equal(relationshipTopId('Husband'), 'romantic-birthday-book');
  assert.equal(relationshipTopId('Best Friend'), 'friend-birthday-book');
  assert.equal(occasionTopId('Wedding'), 'husband-wedding-book');
  assert.equal(occasionTopId('Birthday'), 'husband-birthday-book');
});

test('Interest-only or budget-only products are rejected, and broader explanations use actual matches', () => {
  const preferences = {
    ageGroup: 'adults',
    gender: 'Other',
    interests: ['Books and Literature'],
    personality: ['Minimalist'],
    relationship: 'Husband',
    occasion: 'Wedding',
    minBudget: 500,
    maxBudget: 5000,
  };
  const genericBook = makeContextCandidate(
    'generic-book',
    'Paperback Reader',
    'Books and Literature',
    { personalityTags: ['Minimalist'], price: 4500 }
  );
  assert.deepEqual(scoreAndRankProducts([genericBook], preferences), []);

  const broaderCandle = makeContextCandidate(
    'broader-candle',
    'Sentimental Keepsake Candle',
    'Home Decor',
    {
      interests: ['Home Decor'],
      personalityTags: ['Sentimental'],
      relationshipTags: ['Husband'],
      occasionTags: ['Wedding'],
    }
  );
  const [broaderResult] = scoreAndRankProducts(
    [broaderCandle],
    { ...preferences, allowBroaderSuggestions: true },
    { keywords: ['keepsake candle'] }
  );

  assert.ok(broaderResult);
  assert.deepEqual(broaderResult.matchedInterests, []);
  assert.equal(broaderResult.matchExplanation.includes('Books and Literature'), false);
  assert.equal(broaderResult.matchExplanation.includes('Minimalist'), false);
  assert.match(broaderResult.matchExplanation, /Husband \+ Wedding/);
});

test('Contextually relevant cheaper alternatives remain available below minimum budget', () => {
  const preferences = {
    ageGroup: 'adults',
    gender: 'Other',
    interests: ['Books and Literature'],
    personality: ['Sentimental'],
    relationship: 'Husband',
    occasion: 'Wedding',
    minBudget: 1000,
    maxBudget: 3000,
  };
  const productMetadata = {
    relationshipTags: ['Husband'],
    occasionTags: ['Wedding'],
    personalityTags: ['Sentimental'],
    giftingIntentTags: ['romantic', 'keepsakes'],
  };

  const results = scoreAndRankProducts(
    [
      makeContextCandidate('under-minimum', 'Wedding Keepsake Book', 'Books and Literature', {
        ...productMetadata,
        price: 350,
      }),
      makeContextCandidate('within-budget', 'Wedding Keepsake Album', 'Books and Literature', {
        ...productMetadata,
        price: 1800,
      }),
    ],
    preferences
  );

  assert.deepEqual(
    new Set(results.map((item) => item.id)),
    new Set(['under-minimum', 'within-budget'])
  );
  assert.ok(results.every((item) => item.price <= preferences.maxBudget));
});

test('4. Multiple expanded personality selections affect personalityScore', () => {
  const results = scoreAndRankProducts(CURATED_CATALOGUE, {
    ageGroup: 'adults',
    interests: ['Books and Literature'],
    personality: ['Bookworm', 'Calm', 'Spiritual', 'Intellectual'],
    relationship: 'Mentor',
    occasion: 'Birthday',
    minBudget: 200,
    maxBudget: 1000,
  });

  assert.ok(results.length >= 3);
  const ikigai = results.find((i) => i.id === 'curated-ikigai-book');
  assert.ok(ikigai, 'Expected Ikigai to match Books + Calm/Spiritual/Bookworm');
  assert.ok(ikigai.scoreBreakdown.personality >= 75);
});

test('6. Multiple products returned per selected interest without cross-group duplicates', () => {
  const prefs = {
    ageGroup: 'young_adults',
    interests: ['Gaming', 'Technology and Gadgets', 'Photography'],
    personality: ['Gamer', 'Tech-savvy', 'Creative'],
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 15000,
  };

  const ranked = scoreAndRankProducts(CURATED_CATALOGUE, prefs);
  const grouped = groupRecommendationsByInterest(ranked, prefs, 6);

  assert.equal(grouped.length, 3);
  const seenAcrossGroups = new Set();

  for (const section of grouped) {
    assert.ok(
      section.items.length >= 4,
      `Expected >= 4 products for ${section.interest}, got ${section.items.length}`
    );
    for (const item of section.items) {
      assert.equal(
        seenAcrossGroups.has(item.id),
        false,
        `Duplicate product ${item.id} appeared in multiple interest sections`
      );
      seenAcrossGroups.add(item.id);
    }
  }
});

test('7. Unavailable interest returns empty results with honest explanation (no unrelated padding)', () => {
  const prefs = {
    ageGroup: 'adults',
    interests: ['Underwater Basket Weaving'],
    personality: ['Creative'],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 5000,
  };

  const ranked = scoreAndRankProducts(CURATED_CATALOGUE, prefs);
  assert.equal(ranked.length, 0);

  const grouped = groupRecommendationsByInterest(ranked, prefs, 6);
  assert.equal(grouped[0].count, 0);
  assert.ok(grouped[0].emptyReason?.includes('Underwater Basket Weaving'));
});

test('9. Budget filtering strictly excludes products above maxBudget', () => {
  const results = scoreAndRankProducts(CURATED_CATALOGUE, {
    ageGroup: 'young_adults',
    interests: ['Photography', 'Gaming'],
    personality: ['Creative', 'Gamer'],
    relationship: 'Brother',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 3000,
  });

  assert.ok(results.length > 0);
  for (const item of results) {
    if (item.price !== null) {
      assert.ok(item.price <= 3000, `${item.title} exceeded maxBudget 3000: ${item.price}`);
    }
  }
});

test('Weighted score formula 35/15/40/10 incorporates contextual relevance', () => {
  const sample = [
    {
      id: 'test-item-1',
      title: 'Test Camera',
      description: 'Instant camera',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
      minAge: 10,
      maxAge: 80,
      price: 5000,
      priceStatus: 'verified',
      currency: 'INR',
      imageUrl: '/assets/gifts/photography.svg',
      productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
      merchant: 'Amazon',
    },
  ];

  const [ranked] = scoreAndRankProducts(sample, {
    ageGroup: 'adults',
    interests: ['Photography'],
    personality: ['Creative'],
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 1000,
    maxBudget: 6000,
  });

  const expected = Math.round(
    0.35 * ranked.scoreBreakdown.interest +
    0.15 * ranked.scoreBreakdown.personality +
    0.4 * ranked.scoreBreakdown.context +
    0.1 * ranked.scoreBreakdown.budget
  );
  assert.equal(ranked.matchScore, expected);
});

test('Schema accepts unlimited interests and personalities, deduplicates, and validates exact 3 gender options', () => {
  const manyInterests = [
    'Technology and Gadgets',
    'Gaming',
    'Photography',
    'Books and Literature',
    'Coffee and Tea',
    'Music and Instruments',
    'Art and Creativity',
    'Stationery',
    'Home Decor',
    'Travel and Adventure',
    'Fitness and Sports',
    'DIY and Crafts',
    'Gaming', // duplicate should be deduplicated cleanly
  ];
  const manyPersonalities = [
    'Creative',
    'Artistic',
    'Tech-savvy',
    'Gamer',
    'Bookworm',
    'Music lover',
    'Calm',
    'Curious',
    'Minimalist',
    'Practical',
    'Creative', // duplicate
  ];

  const parsedMale = recommendRequestSchema.parse({
    ageGroup: 'young_adults',
    gender: 'Male',
    interests: manyInterests,
    personality: manyPersonalities,
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 15000,
  });

  assert.equal(parsedMale.gender, 'Male');
  assert.equal(parsedMale.interests.length, 12);
  assert.equal(parsedMale.personality.length, 10);

  // Compulsory gender: missing or empty gender must fail validation
  assert.throws(() =>
    recommendRequestSchema.parse({
      ageGroup: 'adults',
      interests: ['Books and Literature'],
      personality: ['Bookworm'],
      relationship: 'Mentor',
      occasion: 'Birthday',
      minBudget: 200,
      maxBudget: 2000,
    })
  );

  // Invalid gender option outside Male/Female/Other must fail validation
  assert.throws(() =>
    recommendRequestSchema.parse({
      ageGroup: 'adults',
      gender: 'PreferNotToSay',
      interests: ['Books and Literature'],
      personality: ['Bookworm'],
      relationship: 'Mentor',
      occasion: 'Birthday',
      minBudget: 200,
      maxBudget: 2000,
    })
  );
});

test('Gender remains soft personalization for products without explicit gender conflicts', () => {
  const gamingFemale = scoreAndRankProducts(CURATED_CATALOGUE, {
    ageGroup: 'young_adults',
    gender: 'Female',
    interests: ['Gaming'],
    personality: ['Gamer', 'Competitive'],
    relationship: 'Sister',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 15000,
  });

  assert.ok(gamingFemale.length >= 4);
  for (const item of gamingFemale) {
    assert.ok(
      item.matchedInterests.includes('Gaming'),
      `Non-gaming product ${item.title} leaked when gender=Female`
    );
    const expected = Math.round(
      0.35 * item.scoreBreakdown.interest +
      0.15 * item.scoreBreakdown.personality +
      0.4 * item.scoreBreakdown.context +
      0.1 * item.scoreBreakdown.budget
    );
    assert.equal(item.matchScore, expected);
  }

  const gamingOmitted = scoreAndRankProducts(CURATED_CATALOGUE, {
    ageGroup: 'young_adults',
    interests: ['Gaming'],
    personality: ['Gamer', 'Competitive'],
    relationship: 'Sister',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 15000,
  });
  assert.equal(gamingOmitted.length, gamingFemale.length);

  // Many selected interests strictly match selected interests only and support grouped sections
  const twelveInterests = [
    'Gaming',
    'Technology and Gadgets',
    'Photography',
    'Books and Literature',
    'Coffee and Tea',
    'Stationery',
    'Home Decor',
    'Pets',
    'Fitness and Sports',
    'Travel and Adventure',
    'Music and Instruments',
    'Art and Creativity',
  ];
  const manyPrefs = {
    ageGroup: 'adults',
    gender: 'Other',
    interests: twelveInterests,
    personality: ['Creative', 'Practical', 'Curious', 'Bookworm', 'Tech-savvy', 'Music lover', 'Calm', 'Minimalist', 'Foodie'],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 300,
    maxBudget: 12000,
  };
  const manyRanked = scoreAndRankProducts(CURATED_CATALOGUE, manyPrefs);
  const manyGrouped = groupRecommendationsByInterest(manyRanked, manyPrefs, 6);
  assert.equal(manyGrouped.length, 12);
  for (const item of manyRanked) {
    assert.ok(item.matchedInterests.some((m) => twelveInterests.includes(m)));
  }
});

test('Excludes explicitly gender-specific products for an incompatible selected gender', () => {
  const mangalsutra = {
    id: 'mangalsutra-test',
    title: 'Silver Karishma Mangalsutra Chain',
    description: 'Traditional silver mangalsutra chain.',
    category: 'Jewellery & Accessories',
    interests: ['Jewellery'],
    personalityTags: ['Sentimental', 'Traditional'],
    occasionTags: ['Birthday'],
    relationshipTags: ['Wife', 'Girlfriend'],
    minAge: 18,
    maxAge: 80,
    price: 2999,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
    merchant: 'Amazon',
  };
  const preferences = {
    ageGroup: 'adults',
    interests: ['Jewellery'],
    personality: ['Traditional'],
    relationship: 'Wife',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 5000,
  };

  const maleRecipientResults = scoreAndRankProducts([mangalsutra], {
    ...preferences,
    gender: 'Male',
  });
  const femaleRecipientResults = scoreAndRankProducts([mangalsutra], {
    ...preferences,
    gender: 'Female',
  });
  const pearlAnklet = {
    ...mangalsutra,
    id: 'pearl-anklet-test',
    title: 'Silver Bloom Pearl Anklet',
    description: '925 sterling silver anklet with pearl accents.',
  };
  const maleAnkletResults = scoreAndRankProducts([pearlAnklet], {
    ...preferences,
    gender: 'Male',
  });
  const femaleAnkletResults = scoreAndRankProducts([pearlAnklet], {
    ...preferences,
    gender: 'Female',
  });

  assert.equal(maleRecipientResults.length, 0);
  assert.equal(femaleRecipientResults.length, 1);
  assert.equal(maleAnkletResults.length, 0);
  assert.equal(femaleAnkletResults.length, 1);
});

test('Valentine gifts for romantic partners require both occasion and relationship fit', () => {
  const tea = {
    id: 'tea-test',
    title: 'Premium Darjeeling First Flush Tea',
    description: 'Premium loose-leaf Darjeeling tea.',
    category: 'Coffee & Tea',
    interests: ['Food and Cooking'],
    personalityTags: ['Calm', 'Foodie'],
    occasionTags: ['Anniversary'],
    relationshipTags: ['Mother', 'Father', 'Colleague'],
    minAge: 18,
    maxAge: 80,
    price: 1699,
    priceStatus: 'verified',
    currency: 'INR',
    availability: 'in_stock',
    productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
    merchant: 'Amazon',
  };
  const preferences = {
    ageGroup: 'adults',
    gender: 'Male',
    interests: ['Food and Cooking'],
    personality: ['Calm', 'Foodie'],
    relationship: 'Partner',
    occasion: "Valentine's Day",
    minBudget: 1000,
    maxBudget: 3000,
  };

  assert.equal(scoreAndRankProducts([tea], preferences).length, 0);

  const valentineTeaForPartner = {
    ...tea,
    occasionTags: ["Valentine's Day"],
    relationshipTags: ['Partner'],
  };
  // Policy: an ordinary tea matching the selected Food interest is admitted as an ordinary item, never as romantic.
  const ordinary = scoreAndRankProducts([valentineTeaForPartner], preferences);
  assert.equal(ordinary.length, 1);
  assert.equal(isTrustedRomantic(ordinary[0]), false);

  // The same fit becomes eligible once the product is explicitly classified as romantic.
  TRUSTED_GIFT_CLASSIFICATIONS.set(
    'tea-test',
    classificationForProduct(valentineTeaForPartner, {
      isRomantic: true,
      isIntimate: false,
      expectedSources: ['curated-catalogue'],
      basis: 'test fixture',
      reviewedAt: '2026-12-09',
    })
  );
  try {
    assert.equal(scoreAndRankProducts([valentineTeaForPartner], preferences).length, 1);
  } finally {
    TRUSTED_GIFT_CLASSIFICATIONS.delete('tea-test');
  }
});

test('Hard budget, availability, and link gates reject over-budget, null-price, out_of_stock, and search links even when score is high', () => {
  const candidates = [
    {
      id: 'valid-1',
      title: 'Instant Camera',
      description: 'Compact instant camera',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
      minAge: 10,
      maxAge: 70,
      price: 4500,
      priceStatus: 'verified',
      currency: 'INR',
      availability: 'in_stock',
      productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
      merchant: 'Amazon',
    },
    {
      id: 'over-budget',
      title: 'Pro Instant Camera',
      description: 'Premium camera bundle',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
      price: 6500,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.amazon.in/dp/B09BNV2Q49',
      merchant: 'Amazon',
    },
    {
      id: 'null-price',
      title: 'Unknown Price Tripod',
      description: 'Camera tripod',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
      price: null,
      priceStatus: 'unavailable',
      availability: 'in_stock',
      productUrl: 'https://www.amazon.in/dp/B074CWD7MS',
      merchant: 'Amazon',
    },
    {
      id: 'sold-out',
      title: 'Sold Out Instant Camera',
      description: 'Compact camera',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
      price: 4000,
      priceStatus: 'verified',
      availability: 'out_of_stock',
      productUrl: 'https://www.amazon.in/dp/B00LZPQNZ0',
      merchant: 'Amazon',
    },
    {
      id: 'bad-link',
      title: 'Search Link Camera',
      description: 'Compact camera',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Best Friend'],
      price: 4000,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.amazon.in/s?k=camera',
      merchant: 'Amazon',
    },
  ];

  const ranked = scoreAndRankProducts(candidates, {
    ageGroup: 'young_adults',
    gender: 'Other',
    interests: ['Photography'],
    personality: ['Creative'],
    relationship: 'Best Friend',
    occasion: 'Birthday',
    minBudget: 1000,
    maxBudget: 5000,
    allowBroaderSuggestions: true,
  });

  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, 'valid-1');
});

test('Gemini keywords and productTypes meaningfully differentiate products and guide broader suggestions', () => {
  const candidates = [
    {
      id: 'tea-generic',
      title: 'Assorted Tea Sampler Box',
      description: 'Selection of green herbal teas.',
      category: 'Coffee & Tea',
      interests: ['Coffee and Tea'],
      personalityTags: ['Calm'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Friend'],
      price: 1100,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.vahdam.in/products/tea-box',
      merchant: 'Vahdam',
    },
    {
      id: 'coffee-press',
      title: 'Borosilicate French Press Coffee Maker',
      description: 'Artisan French press coffee brewer for minimalist mornings.',
      category: 'Coffee & Tea',
      interests: ['Coffee and Tea'],
      personalityTags: ['Calm'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Friend'],
      price: 1100,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.flipkart.com/instacuppa-french-press/p/itm52089d072d65f',
      merchant: 'Flipkart',
    },
    {
      id: 'broader-mug',
      title: 'Handcrafted Ceramic Coffee Mug Set',
      description: 'Warm earthy stoneware mugs for cozy home decor.',
      category: 'Home Decor',
      interests: ['Home Decor'],
      personalityTags: ['Calm'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Friend'],
      price: 900,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.chumbak.com/products/ceramic-mug-set',
      merchant: 'Chumbak',
    },
    {
      id: 'unrelated-broader',
      title: 'Car Tyre Inflator Pump',
      description: 'Portable 12V compressor for car tyres.',
      category: 'Cars',
      interests: ['Cars and Automobiles'],
      personalityTags: ['Calm'],
      occasionTags: ['Birthday'],
      relationshipTags: ['Friend'],
      price: 1500,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.amazon.in/dp/B09TYRE123',
      merchant: 'Amazon',
    },
  ];

  const strictRanked = scoreAndRankProducts(
    candidates,
    {
      ageGroup: 'adults',
      gender: 'Other',
      interests: ['Coffee and Tea'],
      personality: ['Calm'],
      relationship: 'Friend',
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 3000,
      allowBroaderSuggestions: false,
    },
    {
      categories: ['Coffee and Tea'],
      productTypes: ['French Press Coffee Maker'],
      keywords: ['french press', 'ceramic'],
      keywordsByInterest: { 'Coffee and Tea': ['french press'] },
    }
  );

  assert.equal(strictRanked.length, 2);
  assert.equal(strictRanked[0].id, 'coffee-press');
  assert.ok(
    strictRanked[0].scoreBreakdown.interest > strictRanked[1].scoreBreakdown.interest,
    `Expected AI-matched French Press (${strictRanked[0].scoreBreakdown.interest}) to exceed generic tea (${strictRanked[1].scoreBreakdown.interest})`
  );

  const broaderRanked = scoreAndRankProducts(
    candidates,
    {
      ageGroup: 'adults',
      gender: 'Other',
      interests: ['Coffee and Tea'],
      personality: ['Calm'],
      relationship: 'Friend',
      occasion: 'Birthday',
      minBudget: 500,
      maxBudget: 3000,
      allowBroaderSuggestions: true,
    },
    {
      categories: ['Coffee and Tea', 'Home Decor'],
      productTypes: ['French Press Coffee Maker', 'Ceramic Coffee Mug'],
      keywords: ['french press', 'ceramic'],
      keywordsByInterest: { 'Coffee and Tea': ['french press'] },
    }
  );

  assert.ok(broaderRanked.some((p) => p.id === 'broader-mug'));
  assert.equal(
    broaderRanked.some((p) => p.id === 'unrelated-broader'),
    false,
    'Broader mode should stay guided by AI categories/keywords rather than letting unrelated car gadgets pass'
  );
});

test('Boyfriend recommendations exclude women jewellery and reject utilitarian gifts without romantic context', () => {
  const candidates = [
    ...CURATED_CATALOGUE,
    {
      id: 'shopify-giva-heart-necklace',
      title: 'Rose Gold Starry Heart Necklace',
      description: 'Fine sterling silver pendant necklace.',
      category: 'Jewellery & Accessories',
      interests: ['Jewellery', 'Fashion and Accessories'],
      personalityTags: ['Romantic', 'Stylish'],
      occasionTags: ['Birthday', "Valentine's Day", 'Anniversary'],
      relationshipTags: ['Girlfriend', 'Wife'],
      minAge: 16,
      maxAge: 65,
      price: 1899,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.giva.co/products/rose-gold-starry-heart-necklace',
      merchant: 'GIVA',
    },
    {
      id: 'shopify-giva-charm-anklets',
      title: 'Silver Celestial Anklets',
      description: 'Delicate 925 sterling silver anklets.',
      category: 'Jewellery & Accessories',
      interests: ['Jewellery', 'Fashion and Accessories'],
      personalityTags: ['Romantic', 'Minimalist'],
      occasionTags: ['Birthday', "Valentine's Day", 'Anniversary'],
      relationshipTags: ['Girlfriend', 'Wife'],
      minAge: 16,
      maxAge: 65,
      price: 1599,
      priceStatus: 'verified',
      availability: 'in_stock',
      productUrl: 'https://www.giva.co/products/silver-celestial-anklets',
      merchant: 'GIVA',
    },
  ];

  for (const personality of [['Romantic'], ['Tech-savvy', 'Trendy']]) {
    for (const gender of ['Male', 'Other']) {
      const results = scoreAndRankProducts(candidates, {
        ageGroup: 'young_adults',
        gender,
        interests: ['Jewellery', 'Fashion and Accessories', 'Technology and Gadgets', 'Music and Instruments'],
        personality,
        relationship: 'Boyfriend',
        occasion: 'Birthday',
        minBudget: 1000,
        maxBudget: 8000,
      });

      assert.equal(
        results.some((item) => /\b(necklace|anklets?|earrings?|dual tone glittering ring|dual ring pendant)\b/i.test(item.title)),
        false,
        `Unexpected women's jewellery appeared for Boyfriend (${gender}, ${personality.join(',')})`
      );

      const mensBraceletIdx = results.findIndex((i) => i.id === 'curated-giva-pitch-black-bracelet');
      const casioIdx = results.findIndex((i) => i.id === 'curated-casio-vintage-a158wa');
      const projectorIdx = results.findIndex((i) => i.id === 'curated-portronics-beem-540');
      const powerbankIdx = results.findIndex((i) => i.id === 'curated-boat-harry-potter-powerbank');
      const neckbandIdx = results.findIndex((i) => i.id === 'curated-oneplus-bullets-z2');

      assert.ok(mensBraceletIdx >= 0 && casioIdx >= 0 && projectorIdx >= 0);
      assert.equal(powerbankIdx, -1, 'A playful power bank lacks romantic partner context');
      assert.equal(neckbandIdx, -1, 'Generic neckband earphones lack romantic partner context');

      for (const item of results) {
        const expected = Math.round(
          0.35 * item.scoreBreakdown.interest +
          0.15 * item.scoreBreakdown.personality +
          0.4 * item.scoreBreakdown.context +
          0.1 * item.scoreBreakdown.budget
        );
        assert.equal(item.matchScore, expected);
      }
    }
  }
});