import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCurrencyList,
  getExchangeRates,
  resetCurrencyCacheForTests,
} from '../src/services/currency/currencyService.js';
import { userProfileUpdateSchema } from '../src/models/schemas.js';

test('buildCurrencyList includes international currencies and dynamic Frankfurter entries', () => {
  const list = buildCurrencyList({ XYZ: 'Test Currency', USD: 'United States Dollar' });
  const codes = new Set(list.map((c) => c.code));

  for (const required of [
    'INR', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'AED', 'SGD', 'JPY',
    'CHF', 'NZD', 'CNY', 'HKD', 'KRW', 'MYR', 'THB', 'PHP', 'IDR',
    'BRL', 'MXN', 'ZAR', 'XYZ',
  ]) {
    assert.ok(codes.has(required), `Expected currency ${required}`);
  }
  assert.equal(list[0].code, 'INR');
  assert.equal(list.find((c) => c.code === 'JPY')?.decimals, 0);
});

test('getExchangeRates caches Frankfurter responses and falls back gracefully on API failure', async () => {
  resetCurrencyCacheForTests();
  let calls = 0;

  const mockFetch = async (url) => {
    calls += 1;
    if (String(url).includes('/currencies')) {
      return { ok: true, json: async () => ({ USD: 'US Dollar', GBP: 'British Pound' }) };
    }
    return {
      ok: true,
      json: async () => ({
        base: 'INR',
        date: '2026-12-15',
        rates: { USD: 0.012, GBP: 0.0095, EUR: 0.011, AUD: 0.018 },
      }),
    };
  };

  const first = await getExchangeRates({ base: 'INR', fetchImpl: mockFetch });
  assert.equal(first.ratesAvailable, true);
  assert.equal(first.stale, false);
  assert.equal(first.rates.USD, 0.012);
  const callsAfterFirst = calls;

  // Second call uses cache (no extra fetch)
  const second = await getExchangeRates({ base: 'INR', fetchImpl: mockFetch });
  assert.equal(second.rates.GBP, 0.0095);
  assert.equal(calls, callsAfterFirst);

  // When cache is cleared and Frankfurter fails, returns ratesAvailable: false cleanly
  resetCurrencyCacheForTests();
  const failingFetch = async () => {
    throw new Error('Network offline');
  };
  const fallback = await getExchangeRates({ base: 'INR', fetchImpl: failingFetch });
  assert.equal(fallback.ratesAvailable, false);
  assert.equal(fallback.stale, true);
  assert.equal(fallback.rates.INR, 1);
});

test('userProfileUpdateSchema accepts international ISO currency codes and rejects invalid ones', () => {
  assert.equal(userProfileUpdateSchema.parse({ preferredCurrency: 'gbp' }).preferredCurrency, 'GBP');
  assert.equal(userProfileUpdateSchema.parse({ preferredCurrency: 'AUD' }).preferredCurrency, 'AUD');
  assert.throws(() => userProfileUpdateSchema.parse({ preferredCurrency: 'INVALID' }));
});
