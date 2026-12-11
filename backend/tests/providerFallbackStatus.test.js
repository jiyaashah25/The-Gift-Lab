import test from 'node:test';
import assert from 'node:assert/strict';
import { DISCOVERY_QUERY_PLAN } from '../src/services/products/productDiscoveryQueries.js';
import { SerpApiError } from '../src/services/products/serpApiClient.js';
import { SerperError } from '../src/services/products/serperClient.js';
import { runProductDiscoverySync } from '../src/services/products/productSyncService.js';

const NOW = new Date('2026-12-10T06:00:00Z');
const CAMERA = DISCOVERY_QUERY_PLAN.find((e) => e.query === 'instant camera gift India');
const NO_SLEEP = async () => {};

const item = () => ({
  title: 'Fujifilm Instax Mini 12 Instant Camera',
  link: 'https://www.amazon.in/dp/B0FALLBACK1',
  product_id: '1',
  price: '₹6,999',
  extracted_price: 6999,
});
const rateLimited = () => new SerpApiError('rate_limited', 'SerpApi rate limit reached.', { status: 429, retryable: true });

function createFakeDb() {
  const store = new Map();
  const write = (path, data, options) => {
    store.set(path, options?.merge && store.has(path) ? { ...store.get(path), ...structuredClone(data) } : structuredClone(data));
  };
  return {
    store,
    collection: (name) => ({
      doc: (id) => {
        const path = `${name}/${id}`;
        return {
          path,
          async get() { return { exists: store.has(path), data: () => structuredClone(store.get(path)) }; },
          async set(data, options) { write(path, data, options); },
        };
      },
    }),
    batch() {
      const ops = [];
      return {
        set(ref, data, options) { ops.push(() => write(ref.path, data, options)); },
        async commit() { ops.forEach((op) => op()); },
      };
    },
    async runTransaction(fn) {
      return fn({
        async get(ref) { return { exists: store.has(ref.path), data: () => structuredClone(store.get(ref.path)) }; },
        set(ref, data, options) { write(ref.path, data, options); },
        delete(ref) { store.delete(ref.path); },
      });
    },
  };
}

const options = (db, overrides = {}) => ({
  db,
  now: NOW,
  dailySearchLimit: 10,
  maxSearchesPerRun: 2,
  maxLookupsPerRun: 0,
  apiKeyConfigured: true,
  queryPlan: [CAMERA],
  staticProducts: [],
  readExistingRecords: async () => [],
  sleep: NO_SLEEP,
  retryDelayMs: 0,
  serperEnabled: true,
  serperDailySearchLimit: 2,
  serperMaxSearchesPerRun: 1,
  searchFn: async () => { throw rateLimited(); },
  ...overrides,
});

test('SerpApi HTTP 429 with Serper disabled leaves the run quota-exhausted, not completed', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, { serperEnabled: false }));
  assert.equal(summary.status, 'quota-exhausted');
  assert.equal(summary.serperSearchesAttempted, 0);
  assert.equal(summary.quota.reason, 'rate-limited');
});

test('SerpApi HTTP 429 with the Serper daily quota exhausted is quota-exhausted', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, { serperDailySearchLimit: 0 }));
  assert.equal(summary.status, 'quota-exhausted');
  assert.equal(summary.serperSearchesSucceeded, 0);
  assert.equal(summary.diagnostics.serperSkips['daily-limit'], 1);
});

test('SerpApi HTTP 429 with a Serper request failure is quota-exhausted, with the Serper error recorded', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, {
    serperSearchFn: async () => { throw new SerperError('timeout', 'Serper request timed out.'); },
  }));
  assert.equal(summary.status, 'quota-exhausted');
  assert.equal(summary.serperSearchesSucceeded, 0);
  assert.ok(summary.errors.some((e) => e.kind === 'serper-timeout'));
});

test('a successful Serper fallback after SerpApi HTTP 429 completes the run and stores the product', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, {
    serperSearchFn: async () => ({ shopping: [{ ...item(), link: 'https://www.amazon.in/dp/B0FALLBACK1', productId: '1', price: '₹6,999' }] }),
  }));
  assert.equal(summary.serperSearchesSucceeded, 1);
  assert.equal(summary.created, 1);
  assert.equal(summary.status, 'completed');
});

test('a Serper per-run cap of zero leaves the SerpApi 429 run quota-exhausted', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, { serperMaxSearchesPerRun: 0 }));
  assert.equal(summary.status, 'quota-exhausted');
  assert.equal(summary.diagnostics.serperSkips['run-cap'], 1);
});

test('existing SerpApi daily quota exhaustion still reports quota-exhausted when Serper is disabled', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, {
    dailySearchLimit: 0,
    serperEnabled: false,
    searchFn: async () => ({ shopping_results: [] }),
  }));
  assert.equal(summary.status, 'quota-exhausted');
  assert.equal(summary.quota.dailyLimit, 0);
  assert.equal(summary.quota.reason, undefined, 'daily exhaustion keeps its own quota shape');
});

test('a successful Serper fallback followed by a persistence failure makes the run partial', async () => {
  const db = createFakeDb();
  db.batch = () => ({ set() {}, async commit() { throw new Error('UNAVAILABLE: firestore down'); } });
  const summary = await runProductDiscoverySync(options(db, {
    serperSearchFn: async () => ({ shopping: [item()] }),
  }));
  assert.equal(summary.serperSearchesSucceeded, 1);
  assert.equal(summary.persistenceFailures, 1);
  assert.equal(summary.status, 'partial');
});

test('SerpApi 429 errors covered by a successful Serper fallback are counted in diagnostics, not as errors', async () => {
  const db = createFakeDb();
  const summary = await runProductDiscoverySync(options(db, {
    serperSearchFn: async () => ({ shopping: [] }),
  }));
  assert.equal(summary.errors.filter((e) => e.kind === 'rate_limited').length, 0);
  assert.ok(summary.diagnostics.coveredQuotaErrors >= 1);
});
