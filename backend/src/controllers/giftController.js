import { getDb, isFirebaseInitialized } from '../config/firebaseAdmin.js';
import { interpretGiftPreferences } from '../services/gemini/geminiService.js';
import { discoverProducts } from '../services/products/productDiscoveryService.js';
import {
  groupRecommendationsByInterest,
  scoreAndRankProducts,
} from '../services/matching/matchingEngine.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function recommendGifts(req, res) {
  const preferences = { ...req.validatedBody };
  if (preferences.gender === undefined) {
    delete preferences.gender;
  }

  // 1. Interpret recipient preferences via Gemini AI (generates search intelligence, never fake products)
  const { intelligence, aiStatus } = await interpretGiftPreferences(preferences);

  // 2. Discover real verified products via per-interest adapters + verified Firestore fallback
  const { products, discoveryMeta } = await discoverProducts(intelligence, preferences);

  // 3. Score, strictly filter by selected interests, and group up to 6 per selected interest
  const recommendations = scoreAndRankProducts(products, preferences, intelligence);
  const groupedRecommendations = groupRecommendationsByInterest(recommendations, preferences, 6);

  // 4. Persist search history in Firestore for authenticated user
  let searchId = null;
  if (isFirebaseInitialized()) {
    const db = getDb();
    const searchDoc = {
      userId: req.user.uid,
      preferences,
      aiIntelligence: intelligence,
      aiStatus,
      recommendationIds: recommendations.map((item) => item.id),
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
    };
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

export async function getSearchHistory(req, res) {
  const db = getDb();
  const snapshot = await db
    .collection('giftSearches')
    .where('userId', '==', req.user.uid)
    .get();

  const history = snapshot.docs
    .map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 20);

  return sendSuccess(res, history);
}
