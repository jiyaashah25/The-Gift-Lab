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

test('giftCardCreateSchema accepts every template and colour tone', async () => {
  const { GIFT_CARD_TEMPLATES, GIFT_CARD_TONES } = await import('../src/models/schemas.js');
  assert.equal(GIFT_CARD_TEMPLATES.length, 4);
  assert.ok(GIFT_CARD_TONES.includes('auto'));

  for (const template of GIFT_CARD_TEMPLATES) {
    const parsed = giftCardCreateSchema.parse({
      recipientName: 'Anshu',
      senderName: 'Vrushti',
      occasion: 'Birthday',
      message: 'Happy birthday, have a wonderful year!',
      template,
      borderTone: 'gold',
      accentTone: 'plum',
      textTone: 'ivory',
    });
    assert.equal(parsed.template, template);
  }

  assert.throws(() =>
    giftCardCreateSchema.parse({
      recipientName: 'Anshu',
      senderName: 'Vrushti',
      occasion: 'Birthday',
      message: 'Happy birthday!',
      template: 'neon-invalid',
    })
  );
});

test('giftCardCreateSchema fills defaults so older clients keep the original card look', () => {
  const parsed = giftCardCreateSchema.parse({
    recipientName: 'Anshu',
    senderName: 'Vrushti',
    occasion: 'Birthday',
    message: 'Happy birthday, have a wonderful year!',
  });
  assert.equal(parsed.theme, 'terracotta-warm');
  assert.equal(parsed.template, 'classic');
  assert.equal(parsed.borderTone, 'auto');
  assert.equal(parsed.accentTone, 'auto');
  assert.equal(parsed.textTone, 'auto');
});