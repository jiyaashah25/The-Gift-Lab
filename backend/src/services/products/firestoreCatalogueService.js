import { getDb, isFirebaseInitialized } from '../../config/firebaseAdmin.js';
import { CURATED_CATALOGUE } from './curatedCatalogueData.js';

export async function getCuratedProducts() {
  if (!isFirebaseInitialized()) {
    return {
      products: CURATED_CATALOGUE.map((item) => ({ ...item, source: 'curated-catalogue' })),
      sourceName: 'curated-local-verified',
    };
  }

  try {
    const db = getDb();
    const snapshot = await db.collection('gifts').limit(100).get();
    if (snapshot.empty) {
      return {
        products: CURATED_CATALOGUE.map((item) => ({ ...item, source: 'curated-catalogue' })),
        sourceName: 'curated-local-verified',
      };
    }

    const products = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      source: 'firestore-curated',
    }));

    return { products, sourceName: 'firestore-curated' };
  } catch (err) {
    console.warn('[FirestoreCatalogue] Failed to read gifts collection, using verified static catalogue:', err.message);
    return {
      products: CURATED_CATALOGUE.map((item) => ({ ...item, source: 'curated-catalogue' })),
      sourceName: 'curated-local-verified',
    };
  }
}

export async function seedCuratedCatalogueToFirestore() {
  const db = getDb();
  const batch = db.batch();
  for (const item of CURATED_CATALOGUE) {
    const ref = db.collection('gifts').doc(item.id);
    batch.set(ref, item, { merge: true });
  }
  await batch.commit();
  return CURATED_CATALOGUE.length;
}

