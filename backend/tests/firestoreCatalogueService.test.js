import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_CATALOGUE } from '../src/services/products/curatedCatalogueData.js';
import {
  FIRESTORE_CATALOGUE_LIMIT,
  FIRESTORE_WRITE_BATCH_SIZE,
  chunkCatalogueRecords,
  getCuratedProducts,
  mergeCatalogueProducts,
  seedCuratedCatalogueToFirestore,
} from '../src/services/products/firestoreCatalogueService.js';

function createMockDb(products, documentIds = products.map((product) => product.id)) {
  const writes = [];
  let queryLimit = null;
  let documentsRead = 0;
  let queryCount = 0;
  const docs = products.map((product, index) => ({
    id: documentIds[index],
    position: index,
    data: () => product,
  }));
  const makeQuery = (startIndex = 0, pageSize = null) => ({
    limit(value) {
      queryLimit = value;
      return makeQuery(startIndex, value);
    },
    startAfter(lastDoc) {
      return makeQuery(lastDoc.position + 1, pageSize);
    },
    async get() {
      queryCount += 1;
      const page = docs.slice(startIndex, startIndex + pageSize);
      documentsRead += page.length;
      return { empty: page.length === 0, docs: page };
    },
  });
  const db = {
    collection(name) {
      assert.equal(name, 'gifts');
      return {
        orderBy() {
          return makeQuery();
        },
        doc(id) {
          return { id };
        },
      };
    },
    batch() {
      const batchWrites = [];
      return {
        set(ref, product, options) {
          batchWrites.push({ id: ref.id, product, options });
        },
        async commit() {
          writes.push(...batchWrites);
        },
      };
    },
  };
  return {
    db,
    writes,
    getQueryLimit: () => queryLimit,
    getDocumentsRead: () => documentsRead,
    getQueryCount: () => queryCount,
  };
}

test('Firestore catalogue reads the full target and merges static fallback without duplicates', async () => {
  const storedProducts = CURATED_CATALOGUE.slice(0, 2).map((product) => ({
    ...product,
    source: 'curated-catalogue',
  }));
  const { db, getQueryLimit } = createMockDb(storedProducts);
  const result = await getCuratedProducts({ db, firebaseInitialized: true, useCache: false });

  assert.equal(getQueryLimit(), FIRESTORE_CATALOGUE_LIMIT);
  assert.equal(result.products.length, CURATED_CATALOGUE.length);
  assert.equal(result.sourceName, 'firestore-curated');
  assert.equal(result.products[0].id, CURATED_CATALOGUE[0].id);
  assert.equal(result.products[0].source, 'curated-catalogue');
  assert.equal(result.products[0].description, CURATED_CATALOGUE[0].description);
});

test('Firestore catalogue paginates beyond 500 documents and collapses duplicate records', async () => {
  const duplicate = CURATED_CATALOGUE[0];
  const documents = Array.from({ length: FIRESTORE_CATALOGUE_LIMIT + 1 }, () => duplicate);
  const documentIds = documents.map((_, index) => `firestore-copy-${index}`);
  const { db, getDocumentsRead, getQueryCount } = createMockDb(documents, documentIds);

  const result = await getCuratedProducts({ db, firebaseInitialized: true, useCache: false });

  assert.equal(getDocumentsRead(), FIRESTORE_CATALOGUE_LIMIT + 1);
  assert.equal(getQueryCount(), 2);
  assert.equal(result.products.length, CURATED_CATALOGUE.length);
});

test('catalogue merging collapses transitive identity matches', () => {
  const [first, second, bridge] = CURATED_CATALOGUE.slice(0, 3);
  const products = mergeCatalogueProducts(
    [
      { ...first, id: 'existing-a', title: 'Existing A', canonicalProductId: 'canonical-a' },
      { ...second, id: 'existing-b', title: 'Existing B', canonicalProductId: 'canonical-b' },
    ],
    [
      { ...bridge, id: 'bridge', title: 'Existing A', canonicalProductId: 'canonical-b' },
    ]
  );

  assert.equal(products.length, 1);
  assert.equal(products[0].id, 'bridge');
});

test('catalogue seeding validates records and performs non-destructive batched upserts', async () => {
  const { db, writes } = createMockDb([]);
  const count = await seedCuratedCatalogueToFirestore({ db });

  assert.equal(count, CURATED_CATALOGUE.length);
  assert.equal(writes.length, CURATED_CATALOGUE.length);
  assert.ok(writes.every((write) => write.options.merge === true));
  assert.ok(writes.every((write) => write.id === write.product.id));
});

test('catalogue writes are chunked below Firestore batch limits', () => {
  const records = Array.from({ length: FIRESTORE_WRITE_BATCH_SIZE + 1 }, (_, index) => index);
  const chunks = chunkCatalogueRecords(records);

  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].length, FIRESTORE_WRITE_BATCH_SIZE);
  assert.equal(chunks[1].length, 1);
});
