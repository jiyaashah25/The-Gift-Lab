import { resolveGiftCardDesign, withAlpha } from './gift-card-design';

describe('resolveGiftCardDesign', () => {
    it('keeps the original look for legacy cards that have no template or tone fields', () => {
        const d = resolveGiftCardDesign({ theme: 'terracotta-warm' });
        expect(d.template).toBe('classic');
        expect(d.text).toBe('#F8F3EC');
        expect(d.border).toBe(withAlpha('#F8F3EC', 0.35));
        expect(d.accent).toBe(withAlpha('#F8F3EC', 0.7));
    });

    it('applies chosen border, accent and text tones independently of the background', () => {
        const d = resolveGiftCardDesign({
            theme: 'midnight-gold',
            template: 'corners',
            borderTone: 'gold',
            accentTone: 'plum',
            textTone: 'ivory',
        });
        expect(d.template).toBe('corners');
        expect(d.from).toBe('#35251F');
        expect(d.border).toBe('#D4B06A');
        expect(d.accent).toBe('#C9A0C4');
        expect(d.text).toBe('#F8F3EC');
    });

    it('falls back to classic for an unknown template value', () => {
        const d = resolveGiftCardDesign({ theme: 'dusty-rose', template: 'neon' as never });
        expect(d.template).toBe('classic');
        expect(d.text).toBe('#35251F');
    });
});