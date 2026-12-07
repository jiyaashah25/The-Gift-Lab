import test from 'node:test';
import assert from 'node:assert/strict';
import { GIFT_CARD_THEMES, giftCardCreateSchema } from '../src/models/schemas.js';

test('giftCardCreateSchema accepts all curated gift card color themes and rejects unknown themes', () => {
  assert.equal(GIFT_CARD_THEMES.length, 10);

  for (const theme of GIFT_CARD_THEMES) {
    const parsed = giftCardCreateSchema.parse({
      recipientName: 'Anshu',
      senderName: 'Vrushti',
      occasion: 'First Intern',
      message: 'Wishing you the very best on your milestone!',
      theme,
    });
    assert.equal(parsed.theme, theme);
  }

  assert.throws(() =>
    giftCardCreateSchema.parse({
      recipientName: 'Anshu',
      senderName: 'Vrushti',
      occasion: 'Birthday',
      message: 'Happy birthday!',
      theme: 'neon-invalid',
    })
  );
});
