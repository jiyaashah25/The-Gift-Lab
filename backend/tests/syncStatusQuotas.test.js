import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { istDateKey, getSyncStatus, SERPER_QUOTA_DOC, QUOTA_DOC, SYNC_STATE_COLLECTION } from '../src/services/products/productSyncService.js';

const TODAY = istDateKey(new Date());
const OLD_DAY = '2000-01-01';

function fakeDb(docs) {
  const store = new Map(Object.entries(docs).map(([id, data]) => [`${SYNC_STATE_COLLECTION}/${id}`, data]));
  return {
    collection: (name) => ({
      doc: (id) => {
        const path = `${name}/${id}`;
        return {
          async get() { return { exists: store.has(path), data: () => structuredClone(store.get(path)) }; },
        };
      },
    }),
  };
}

async function withSerperKey(value, fn) {
  const original = env.serper.apiKey;
  env.serper.apiKey = value;
  try { return await fn(); } finally { env.serper.apiKey = original; }
}

test('status reports separate SerpApi and Serper usage for today and remaining quota', async () => {
  const db = fakeDb({
    [QUOTA_DOC]: { date: TODAY, searchesUsed: 3, cursor: 5 },
    [SERPER_QUOTA_DOC]: { date: TODAY, searchesUsed: 1, cursor: 2 },
  });
  const status = await getSyncStatus(db);
  assert.equal(status.searchesUsedToday, 3);
  assert.equal(status.remainingToday, Math.max(0, env.serpApi.dailySearchLimit - 3));
  assert.equal(status.nextRotationIndex, 5);
  assert.equal(status.serperSearchesUsedToday, 1);
  assert.equal(status.serperDailySearchLimit, env.serper.dailySearchLimit);
  assert.equal(status.serperRemainingToday, Math.max(0, env.serper.dailySearchLimit - 1));
  assert.equal(status.serperNextRotationIndex, 2);
});

test('an exhausted Serper quota reports zero remaining', async () => {
  const db = fakeDb({ [SERPER_QUOTA_DOC]: { date: TODAY, searchesUsed: env.serper.dailySearchLimit + 5, cursor: 0 } });
  const status = await getSyncStatus(db);
  assert.equal(status.serperRemainingToday, 0);
});

test('usage from an earlier India day is reported as zero for both providers, and the cursors carry over', async () => {
  const db = fakeDb({
    [QUOTA_DOC]: { date: OLD_DAY, searchesUsed: 4, cursor: 7 },
    [SERPER_QUOTA_DOC]: { date: OLD_DAY, searchesUsed: 2, cursor: 3 },
  });
  const status = await getSyncStatus(db);
  assert.equal(status.searchesUsedToday, 0);
  assert.equal(status.remainingToday, env.serpApi.dailySearchLimit);
  assert.equal(status.serperSearchesUsedToday, 0);
  assert.equal(status.serperRemainingToday, env.serper.dailySearchLimit);
  assert.equal(status.nextRotationIndex, 7);
  assert.equal(status.serperNextRotationIndex, 3);
});

test('configuration state reflects whether a Serper key is set, without exposing it', async () => {
  const secret = 'serper-status-secret-value-99';
  const db = fakeDb({});
  await withSerperKey('', async () => {
    assert.equal((await getSyncStatus(db)).serperConfigured, false);
  });
  await withSerperKey(secret, async () => {
    const status = await getSyncStatus(db);
    assert.equal(status.serperConfigured, true);
    assert.equal(JSON.stringify(status).includes(secret), false, 'the key is never serialised');
  });
});

test('existing SerpApi status fields are all still present', async () => {
  const status = await getSyncStatus(fakeDb({}));
  for (const field of ['serpApiConfigured', 'date', 'searchesUsedToday', 'dailySearchLimit', 'remainingToday', 'nextRotationIndex', 'planSize', 'lastRun']) {
    assert.ok(field in status, field);
  }
});