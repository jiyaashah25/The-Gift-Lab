import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyProviderError, isProviderQuotaError } from '../src/services/products/serpApiClient.js';

test('clear quota messages are classified as quota exhaustion', () => {
  const quotaMessages = [
    'Your account has run out of searches.',
    'You have run out of credits.',
    'Daily search limit reached.',
    'Credits exhausted.',
    'Rate limit exceeded.',
    'Your monthly search limit has been reached.',
  ];
  for (const message of quotaMessages) {
    assert.equal(classifyProviderError(message), 'quota_exhausted', message);
  }
});

test('unrelated messages that contain generic words are not quota exhaustion', () => {
  const unrelated = [
    'Product is out of stock',
    'The request exceeded expectations',
    'Quota of images is shown in the gallery',
    'Google Product hasn\'t returned any results for this query.',
    'The search returned exceeded results for your filter',
  ];
  for (const message of unrelated) {
    assert.equal(classifyProviderError(message), 'api_error', message);
  }
});

test('authentication takes precedence over quota wording in the same message', () => {
  assert.equal(classifyProviderError('Invalid API key. You have run out of credits.'), 'auth');
  assert.equal(classifyProviderError('Unauthorized: credits exhausted'), 'auth');
});

test('invalid key messages are auth errors and are never fallback triggers', () => {
  assert.equal(classifyProviderError('Invalid API key provided.'), 'auth');
  assert.equal(isProviderQuotaError({ kind: classifyProviderError('Invalid API key provided.') }), false);
});

test('only quota kinds trigger the fallback', () => {
  assert.equal(isProviderQuotaError({ kind: 'quota_exhausted' }), true);
  assert.equal(isProviderQuotaError({ kind: 'rate_limited' }), true);
  assert.equal(isProviderQuotaError({ kind: classifyProviderError('Product is out of stock') }), false);
});