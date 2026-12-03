/**
 * Custom Weighted Gift Matching Engine
 *
 * Formula:
 * Final Score = (0.40 * Interest Match) + (0.25 * Personality Match)
 *             + (0.20 * Occasion Match) + (0.15 * Budget Match)
 *
 * Every component and the final score are strictly normalized to 0..100.
 */

const AGE_GROUP_RANGES = {
  kids: [3, 12],
  teens: [13, 19],
  young_adults: [20, 30],
  adults: [31, 59],
  seniors: [60, 100],
};

function normalizeTokens(values = []) {
  return values.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
}

function computeOverlapScore(userValues, productValues, aiKeywords = [], textBlob = '') {
  const targetTokens = normalizeTokens(userValues);
  const candidateTokens = new Set(normalizeTokens(productValues));

  if (targetTokens.length === 0) return 0;

  let directMatches = 0;
  for (const token of targetTokens) {
    if (candidateTokens.has(token)) {
      directMatches += 1;
      continue;
    }
    // Partial substring match across tags or category
    const hasPartial = Array.from(candidateTokens).some(
      (tag) => tag.includes(token) || token.includes(tag)
    );
    if (hasPartial) {
      directMatches += 0.75;
    }
  }

  let score = (directMatches / targetTokens.length) * 100;

  // Small boost up to +15 if AI-generated keywords match product title/description
  if (aiKeywords.length > 0 && textBlob) {
    const normalizedBlob = textBlob.toLowerCase();
    const keywordHits = normalizeTokens(aiKeywords).filter((kw) => normalizedBlob.includes(kw)).length;
    if (keywordHits > 0) {
      score = Math.min(100, score + Math.min(15, keywordHits * 5));
    }
  }

  return Math.round(Math.max(0, Math.min(100, score)));
}

function computeBudgetScore(price, priceStatus, minBudget, maxBudget) {
  if (price === null || price === undefined || priceStatus === 'unavailable') {
    return 40;
  }
  if (price > maxBudget) {
    return 0;
  }
  if (price >= minBudget && price <= maxBudget) {
    // Prefer items nicely centered inside the user's comfortable range
    const span = Math.max(1, maxBudget - minBudget);
    const midpoint = minBudget + span * 0.6;
    const distance = Math.abs(price - midpoint) / span;
    return Math.round(Math.max(75, Math.min(100, 100 - distance * 25)));
  }
  // Below minBudget: still affordable, slightly lower alignment score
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

function buildMatchExplanation(product, preferences, breakdown) {
  const reasons = [];
  const userInterests = normalizeTokens(preferences.interests);
  const matchedInterests = (product.interests || []).filter((tag) =>
    userInterests.includes(tag.toLowerCase())
  );
  if (matchedInterests.length > 0) {
    reasons.push(`Matches ${matchedInterests.join(' & ')} interests`);
  }

  const userPersonality = normalizeTokens(preferences.personality);
  const matchedPersonality = (product.personalityTags || []).filter((tag) =>
    userPersonality.includes(tag.toLowerCase())
  );
  if (matchedPersonality.length > 0) {
    reasons.push(`suits a ${matchedPersonality.join(', ')} personality`);
  }

  const matchedOccasion = (product.occasionTags || []).find(
    (occ) => occ.toLowerCase() === preferences.occasion.toLowerCase()
  );
  if (matchedOccasion) {
    reasons.push(`well-suited for ${matchedOccasion}`);
  }

  if (product.price !== null && product.price <= preferences.maxBudget) {
    if (product.price >= preferences.minBudget) {
      reasons.push(`fits within your ₹${preferences.minBudget.toLocaleString('en-IN')}–₹${preferences.maxBudget.toLocaleString('en-IN')} budget`);
    } else {
      reasons.push(`under your ₹${preferences.maxBudget.toLocaleString('en-IN')} budget ceiling`);
    }
  }

  if (reasons.length === 0) {
    return `Aligned across ${preferences.occasion} preferences (overall score ${Math.round(
      0.4 * breakdown.interest +
        0.25 * breakdown.personality +
        0.2 * breakdown.occasion +
        0.15 * breakdown.budget
    )}%).`;
  }

  const first = reasons[0];
  const rest = reasons.slice(1);
  return rest.length > 0 ? `${first}, ${rest.join(', ')}.` : `${first}.`;
}

export function scoreAndRankProducts(products, preferences, aiIntelligence = { keywords: [] }) {
  const scored = [];

  for (const product of products) {
    // Hard constraint: exclude verified/indicative products that exceed maxBudget
    if (product.price !== null && product.price > preferences.maxBudget) {
      continue;
    }

    // Filter out items clearly mismatched for the recipient's age group
    if (!isAgeAppropriate(product, preferences)) {
      continue;
    }

    const textBlob = `${product.title} ${product.description} ${product.category}`;

    const interestScore = computeOverlapScore(
      preferences.interests,
      [...(product.interests || []), product.category],
      aiIntelligence.keywords || [],
      textBlob
    );

    const personalityScore = computeOverlapScore(
      preferences.personality,
      product.personalityTags || []
    );

    const occasionScore = computeOverlapScore(
      [preferences.occasion],
      product.occasionTags || []
    );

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

    // Only keep products with meaningful relevance (> 15)
    if (matchScore < 15) {
      continue;
    }

    const scoreBreakdown = {
      interest: interestScore,
      personality: personalityScore,
      occasion: occasionScore,
      budget: budgetScore,
    };

    scored.push({
      ...product,
      matchScore,
      scoreBreakdown,
      matchExplanation: buildMatchExplanation(product, preferences, scoreBreakdown),
    });
  }

  return scored.sort((a, b) => b.matchScore - a.matchScore);
}

