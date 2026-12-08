import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import {
  clearGeminiCache,
  interpretGiftPreferences,
} from '../src/services/gemini/geminiService.js';

test('deterministic fallback adds romantic search terms for romantic partner relationships only', async () => {
  const originalApiKey = env.gemini.apiKey;
  env.gemini.apiKey = '';
  clearGeminiCache();

  const preferences = {
    ageGroup: 'adults',
    interests: ['Photography'],
    personality: ['Creative'],
    occasion: 'Birthday',
    minBudget: 1000,
    maxBudget: 5000,
  };

  try {
    for (const relationship of [
      'Boyfriend',
      'Girlfriend',
      'Husband',
      'Wife',
      'Partner',
      'Partner / Spouse',
      'Fiancé / Fiancée',
    ]) {
      const { intelligence, aiStatus } = await interpretGiftPreferences({
        ...preferences,
        relationship,
      });

      assert.equal(aiStatus.provider, 'deterministic-fallback');
      assert.ok(intelligence.keywordsByInterest.Photography.includes('romantic photography'));
      assert.ok(intelligence.keywordsByInterest.Photography.includes('keepsake photography'));
    }

    const { intelligence } = await interpretGiftPreferences({
      ...preferences,
      relationship: 'Boss',
    });
    assert.equal(intelligence.keywords.includes('romantic photography'), false);
    assert.equal(intelligence.keywords.includes('keepsake photography'), false);
  } finally {
    env.gemini.apiKey = originalApiKey;
    clearGeminiCache();
  }
});
