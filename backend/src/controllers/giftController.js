import { getDb, isFirebaseInitialized } from '../config/firebaseAdmin.js';
import { generateGiftNote, interpretGiftPreferences, rerankCandidatesWithGemini } from '../services/gemini/geminiService.js';
import { CURATED_CATALOGUE } from '../services/products/curatedCatalogueData.js';
import { discoverProducts } from '../services/products/productDiscoveryService.js';
import {
  groupRecommendationsByInterest,
  rankRecommendationsWithFallback,
} from '../services/matching/matchingEngine.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { buildShareFields, buildUnshareFields, isShareActive } from '../services/sharing/shareRules.js';

const CURATED_BY_ID = new Map(CURATED_CATALOGUE.map((item) => [item.id, item]));

function stripUndefinedDeep(value) {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item));
  }
  if (value && typeof value === 'object') {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeep(val);
      }
    }
    return cleaned;
  }
  return value;
}

function hydrateLegacyPreviewProduct(preview) {
  const catalogMatch = preview?.id ? CURATED_BY_ID.get(preview.id) : null;
  const productInterests = catalogMatch?.interests || [];

  return {
    id: preview.id,
    title: preview.title || catalogMatch?.title || 'Saved Gift Recommendation',
    description:
      catalogMatch?.description ||
      'Previously recommended gift saved in your Gift Lab search archive.',
    imageUrl: preview.imageUrl || catalogMatch?.imageUrl || '/assets/gifts/placeholder.svg',
    imageType: catalogMatch?.imageType || 'marketplace',
    secondaryImageUrl: catalogMatch?.secondaryImageUrl ?? null,
    images: catalogMatch?.images || (preview.imageUrl ? [preview.imageUrl] : []),
    price: preview.price ?? catalogMatch?.price ?? null,
    priceStatus: preview.priceStatus || catalogMatch?.priceStatus || 'indicative',
    currency: catalogMatch?.currency || 'INR',
    merchant: preview.merchant || catalogMatch?.merchant || 'Curated',
    productUrl: preview.productUrl || catalogMatch?.productUrl || '#',
    category: catalogMatch?.category || 'Curated Gift',
    interests: productInterests,
    personalityTags: catalogMatch?.personalityTags || [],
    occasionTags: catalogMatch?.occasionTags || [],
    availability: catalogMatch?.availability || 'Check merchant page',
    lastVerifiedAt: catalogMatch?.lastVerifiedAt ?? null,
    source: catalogMatch?.source || 'saved-search-preview',
    matchScore: typeof preview.matchScore === 'number' ? preview.matchScore : 80,
    scoreBreakdown: {
      interest: 100,
      personality: 80,
      context: 80,
      budget: 80,
    },
    matchExplanation: 'Saved from your original gift search.',
    matchedInterests: productInterests,
  };
}

function normalizeSavedRecommendation(recommendation) {
  const scoreBreakdown =
    recommendation?.scoreBreakdown &&
      typeof recommendation.scoreBreakdown === 'object' &&
      !Array.isArray(recommendation.scoreBreakdown)
      ? recommendation.scoreBreakdown
      : {};

  return {
    ...recommendation,
    scoreBreakdown: {
      interest: Number.isFinite(scoreBreakdown.interest) ? scoreBreakdown.interest : 0,
      personality: Number.isFinite(scoreBreakdown.personality) ? scoreBreakdown.personality : 0,
      context: Number.isFinite(scoreBreakdown.context)
        ? scoreBreakdown.context
        : Number.isFinite(scoreBreakdown.occasion)
          ? scoreBreakdown.occasion
          : 0,
      budget: Number.isFinite(scoreBreakdown.budget) ? scoreBreakdown.budget : 0,
    },
  };
}

export function buildSavedRecommendationResult(searchId, data) {
  const preferences = data?.preferences || {
    ageGroup: 'young_adults',
    interests: [],
    personality: [],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 0,
    maxBudget: 5000,
  };

  const intelligence = data?.aiIntelligence || {
    categories: preferences.interests || [],
    productTypes: [],
    keywords: [],
    considerations: [],
    reasoning: 'Loaded from your saved Gift Lab search.',
  };

  const recommendations = (Array.isArray(data?.recommendations)
    ? data.recommendations
    : (Array.isArray(data?.recommendationsPreview) ? data.recommendationsPreview : []).map((item) =>
      hydrateLegacyPreviewProduct(item)
    )
  ).map(normalizeSavedRecommendation);

  const groupedRecommendations =
    Array.isArray(data?.groupedRecommendations) && data.groupedRecommendations.length > 0
      ? data.groupedRecommendations.map((group) => ({
        ...group,
        items: Array.isArray(group?.items) ? group.items.map(normalizeSavedRecommendation) : [],
      }))
      : groupRecommendationsByInterest(recommendations, preferences, 6);

  const discoveryMeta = data?.discoveryMeta || {
    providers: [],
    curatedFallbackUsed: true,
    curatedSource: 'saved-search-archive',
    totalCandidateCount: recommendations.length,
  };

  return {
    searchId,
    preferences,
    intelligence,
    recommendations,
    groupedRecommendations,
    meta: {
      aiStatus: data?.aiStatus || {
        provider: 'saved-search',
        model: null,
        usedFallback: false,
        reason: null,
      },
      discoveryMeta,
      totalMatches:
        typeof data?.totalMatches === 'number' ? data.totalMatches : recommendations.length,
    },
  };
}

async function hasAdultConsent(uid) {
  try {
    const snap = await getDb().collection('users').doc(uid).get();
    return snap.exists && snap.data()?.adultConsent?.confirmed === true;
  } catch {
    // Fail closed: if the profile cannot be read, adult items stay hidden.
    return false;
  }
}

export async function recommendGifts(req, res) {
  const preferences = { ...req.validatedBody };
  delete preferences.adultOptIn;
  preferences.adultOptIn = await hasAdultConsent(req.user.uid);
  if (preferences.gender === undefined) {
    delete preferences.gender;
  }

  // 1. Interpret recipient preferences via Gemini AI (generates search intelligence, never fake products)
  const { intelligence, aiStatus } = await interpretGiftPreferences(preferences);

  // 2. Discover real verified products via per-interest adapters + verified Firestore fallback
  const { products, discoveryMeta } = await discoverProducts(intelligence, preferences);

  // 3. Score, strictly filter by selected interests, and group up to 6 per selected interest.
  //    Only when strict matching returns nothing at all, fall back to clearly labelled verified alternatives
  //    that passed every other gate (age, relationship, occasion, budget, availability, merchant).
  const { recommendations: baseRecommendations, groupedRecommendations: baseGrouped } =
    rankRecommendationsWithFallback(products, preferences, intelligence, 6);

  const recommendations = await rerankCandidatesWithGemini(baseRecommendations, preferences);
  const rankOrder = new Map(recommendations.map((item, idx) => [item.id, idx]));
  const groupedRecommendations = baseGrouped.map((group) => ({
    ...group,
    items: Array.isArray(group.items)
      ? [...group.items].sort(
        (a, b) => (rankOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rankOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER)
      )
      : [],
  }));

  // 4. Persist search history and full generated recommendations in Firestore for authenticated user
  let searchId = null;
  if (isFirebaseInitialized()) {
    const db = getDb();
    const searchDoc = stripUndefinedDeep({
      userId: req.user.uid,
      preferences,
      aiIntelligence: intelligence,
      aiStatus,
      discoveryMeta,
      totalMatches: recommendations.length,
      recommendationIds: recommendations.map((item) => item.id),
      recommendations,
      groupedRecommendations,
      recommendationsPreview: recommendations.slice(0, 6).map((item) => ({
        id: item.id,
        title: item.title,
        price: item.price,
        priceStatus: item.priceStatus,
        merchant: item.merchant,
        matchScore: item.matchScore,
        productUrl: item.productUrl,
        imageUrl: item.imageUrl,
      })),
      createdAt: new Date().toISOString(),
    });
    const docRef = await db.collection('giftSearches').add(searchDoc);
    searchId = docRef.id;
  }

  return sendSuccess(res, {
    searchId,
    preferences,
    intelligence,
    recommendations,
    groupedRecommendations,
    meta: {
      aiStatus,
      discoveryMeta,
      totalMatches: recommendations.length,
    },
  });
}

export async function clearSearchHistory(req, res) {
  const db = getDb();
  const snapshot = await db
    .collection('giftSearches')
    .where('userId', '==', req.user.uid)
    .get();

  let deletedCount = 0;
  if (!snapshot.empty) {
    const batch = db.batch();
    for (const doc of snapshot.docs) {
      batch.delete(doc.ref);
      deletedCount++;
    }
    await batch.commit();
  }

  return sendSuccess(res, { deletedCount });
}

export async function getSearchHistory(req, res) {
  const db = getDb();
  const snapshot = await db
    .collection('giftSearches')
    .where('userId', '==', req.user.uid)
    .get();

  const history = snapshot.docs
    .map((doc) => {
      const data = doc.data() || {};
      return {
        id: doc.id,
        userId: data.userId,
        preferences: data.preferences,
        aiIntelligence: data.aiIntelligence,
        recommendationIds: Array.isArray(data.recommendationIds) ? data.recommendationIds : [],
        recommendationsPreview: Array.isArray(data.recommendationsPreview)
          ? data.recommendationsPreview
          : [],
        totalMatches:
          typeof data.totalMatches === 'number'
            ? data.totalMatches
            : Array.isArray(data.recommendations)
              ? data.recommendations.length
              : Array.isArray(data.recommendationIds)
                ? data.recommendationIds.length
                : 0,
        createdAt: data.createdAt,
      };
    })
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 20);

  return sendSuccess(res, history);
}

export async function findOwnedSearchById(db, searchId, uid) {
  const snap = await db.collection('giftSearches').doc(searchId).get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Saved gift search not found.');
  }

  const data = snap.data() || {};
  if (data.userId !== uid) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this search.');
  }

  return buildSavedRecommendationResult(snap.id, data);
}

export async function getSearchHistoryById(req, res) {
  const db = getDb();
  const result = await findOwnedSearchById(db, req.params.id, req.user.uid);
  return sendSuccess(res, result);
}

export async function getSharedRecommendationById(req, res) {
  const db = getDb();
  const snap = await db.collection('giftSearches').doc(req.params.id).get();
  // Not shared, unshared or expired all look the same from outside: the list does not exist publicly.
  if (!snap.exists || !isShareActive(snap.data())) {
    throw new AppError(404, 'NOT_FOUND', 'Shared gift list not found.');
  }
  const result = buildSavedRecommendationResult(snap.id, snap.data());
  return sendSuccess(res, result);
}

export async function shareSearchHandler(req, res) {
  const db = getDb();
  await findOwnedSearchById(db, req.params.id, req.user.uid);
  const fields = buildShareFields();
  await db.collection('giftSearches').doc(req.params.id).update(fields);
  return sendSuccess(res, { searchId: req.params.id, sharedUntil: fields.sharedUntil });
}

export async function unshareSearchHandler(req, res) {
  const db = getDb();
  await findOwnedSearchById(db, req.params.id, req.user.uid);
  await db.collection('giftSearches').doc(req.params.id).update(buildUnshareFields());
  return sendSuccess(res, { searchId: req.params.id, sharedUntil: null });
}

export async function generateGiftNoteHandler(req, res) {
  const { productTitle, relationship, occasion, personality, recipientName } = req.body || {};
  if (!productTitle || typeof productTitle !== 'string' || !productTitle.trim()) {
    throw new AppError(400, 'BAD_REQUEST', 'productTitle is required.');
  }
  const result = await generateGiftNote({
    productTitle: productTitle.trim(),
    relationship,
    occasion,
    personality,
    recipientName,
  });
  return sendSuccess(res, result);
}