import { getDb, isFirebaseInitialized } from '../config/firebaseAdmin.js';
import { interpretGiftPreferences } from '../services/gemini/geminiService.js';
import { discoverProducts } from '../services/products/productDiscoveryService.js';
import { scoreAndRankProducts } from '../services/matching/matchingEngine.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function recommendGifts(req, res) {
  const preferences = req.validatedBody;

  // 1. Interpret recipient preferences via Gemini AI (generates search intelligence, never fake products)
  const { intelligence, aiStatus } = await interpretGiftPreferences(preferences);

  // 2. Discover real verified products via adapters + verified Firestore fallback
  const { products, discoveryMeta } = await discoverProducts(intelligence.keywords, preferences);

  // 3. Score and rank with the custom weighted matching algorithm (40/25/20/15)
  const recommendations = scoreAndRankProducts(products, preferences, intelligence);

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
    .orderBy('createdAt', 'desc')
    .limit(20)
    .get();

  const history = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  return sendSuccess(res, history);
}

