import { admin, getDb, isFirebaseInitialized } from '../../config/firebaseAdmin.js';
import { CURATED_CATALOGUE } from './curatedCatalogueData.js';
import { validateCatalogueProducts } from './catalogueValidator.js';
import { getProductDeduplicationKeys } from './productNormalizer.js';
import { logger } from '../../utils/logger.js';

export const FIRESTORE_CATALOGUE_LIMIT = 500;
export const FIRESTORE_WRITE_BATCH_SIZE = 400;
const CATALOGUE_CACHE_TTL_MS = 5 * 60 * 1000;

let catalogueCache = {
  fetchedAt: 0,
  products: null,
};

export function clearCuratedCatalogueCache() {
  catalogueCache = { fetchedAt: 0, products: null };
}

export function chunkCatalogueRecords(records, chunkSize = FIRESTORE_WRITE_BATCH_SIZE) {
  if (!Array.isArray(records) || !Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new TypeError('Records must be an array and chunk size must be a positive integer.');
  }

  const chunks = [];
  for (let index = 0; index < records.length; index += chunkSize) {
    chunks.push(records.slice(index, index + chunkSize));
  }
  return chunks;
}

function mergeProductRecords(existing, incoming) {
  const merged = { ...existing, ...incoming };

  for (const field of [
    'title',
    'description',
    'category',
    'price',
    'priceStatus',
    'currency',
    'productUrl',
    'imageUrl',
    'merchant',
  ]) {
    if (
      (merged[field] === undefined || merged[field] === null || merged[field] === '') &&
      existing[field] !== undefined
    ) {
      merged[field] = existing[field];
    }
  }

  for (const field of [
    'interests',
    'genderTags',
    'personalityTags',
    'occasionTags',
    'relationshipTags',
    'giftingIntentTags',
  ]) {
    if ((!Array.isArray(merged[field]) || merged[field].length === 0) && existing[field]?.length) {
      merged[field] = existing[field];
    }
  }

  return merged;
}

export function mergeCatalogueProducts(staticProducts, firestoreProducts) {
  const products = [...staticProducts, ...firestoreProducts];
  const parents = products.map((_, index) => index);
  const findRoot = (index) => {
    if (parents[index] !== index) parents[index] = findRoot(parents[index]);
    return parents[index];
  };
  const union = (left, right) => {
    const leftRoot = findRoot(left);
    const rightRoot = findRoot(right);
    if (leftRoot !== rightRoot) parents[rightRoot] = leftRoot;
  };
  const keyOwners = new Map();

  products.forEach((product, index) => {
    for (const key of getProductDeduplicationKeys(product)) {
      const owner = keyOwners.get(key);
      if (owner === undefined) {
        keyOwners.set(key, index);
      } else {
        union(index, owner);
      }
    }
  });

  const groups = new Map();
  products.forEach((product, index) => {
    const root = findRoot(index);
    const group = groups.get(root) || [];
    group.push(product);
    groups.set(root, group);
  });

  return [...groups.values()].map((group) =>
    group.slice(1).reduce(mergeProductRecords, { ...group[0] })
  );
}

/** Reads every document in the gifts collection, including discovered products. */
export async function readStoredGiftRecords(db = getDb()) {
  const docs = await readAllCatalogueDocuments(db.collection('gifts'));
  return docs.map((doc) => ({ ...doc.data(), id: doc.id }));
}

async function readAllCatalogueDocuments(collection) {
  const pageSize = FIRESTORE_CATALOGUE_LIMIT;
  const documentId = admin.firestore.FieldPath.documentId();
  let query = collection.orderBy(documentId).limit(pageSize);
  const documents = [];

  while (true) {
    const snapshot = await query.get();
    documents.push(...snapshot.docs);
    if (snapshot.docs.length < pageSize) return documents;
    query = query.startAfter(snapshot.docs[snapshot.docs.length - 1]);
  }
}

function localCatalogueResult() {
  return {
    products: mergeCatalogueProducts(CURATED_CATALOGUE, []),
    sourceName: 'curated-local-verified',
  };
}

export async function getCuratedProducts({
  db = null,
  firebaseInitialized = isFirebaseInitialized(),
  useCache = true,
} = {}) {
  if (!firebaseInitialized) return localCatalogueResult();

  const isInjectedDb = db !== null;
  if (
    !isInjectedDb &&
    useCache &&
    catalogueCache.products &&
    Date.now() - catalogueCache.fetchedAt < CATALOGUE_CACHE_TTL_MS
  ) {
    return {
      products: mergeCatalogueProducts(CURATED_CATALOGUE, catalogueCache.products),
      sourceName: catalogueCache.products.length > 0
        ? 'firestore-curated'
        : 'curated-local-verified',
    };
  }

  try {
    const firestore = db || getDb();
    const docs = await readAllCatalogueDocuments(firestore.collection('gifts'));
    const firestoreProducts = docs.map((doc) => {
      const data = doc.data();
      return {
        ...data,
        id: doc.id,
        source: data.source ?? 'firestore-curated',
      };
    });

    if (!isInjectedDb && useCache) {
      catalogueCache = { fetchedAt: Date.now(), products: firestoreProducts };
    }

    return {
      products: mergeCatalogueProducts(CURATED_CATALOGUE, firestoreProducts),
      sourceName: firestoreProducts.length > 0
        ? 'firestore-curated'
        : 'curated-local-verified',
    };
  } catch (err) {
    logger.warn('[FirestoreCatalogue] Failed to read gifts collection, using verified static catalogue:', err.message);
    return localCatalogueResult();
  }
}

export async function seedCuratedCatalogueToFirestore({
  db = getDb(),
  products = CURATED_CATALOGUE,
} = {}) {
  const validation = validateCatalogueProducts(products);
  if (!validation.valid) {
    const details = validation.errors
      .map(({ index, id, field, message }) => `record ${index} (${id || 'missing id'}) ${field}: ${message}`)
      .join('\n');
    throw new Error(`Catalogue validation failed:\n${details}`);
  }

  let written = 0;
  for (const chunk of chunkCatalogueRecords(products)) {
    const batch = db.batch();
    for (const item of chunk) {
      batch.set(db.collection('gifts').doc(item.id), item, { merge: true });
    }
    await batch.commit();
    written += chunk.length;
  }

  clearCuratedCatalogueCache();
  return written;
}