import { shouldShowAdultNotice } from './recommendations';

describe('shouldShowAdultNotice', () => {
    const partner21 = { relationship: 'Boyfriend', age: 25 };

    it('shows the notice for a permitted partner aged 21+ when consent is not confirmed', () => {
        expect(shouldShowAdultNotice(partner21, false)).toBe(true);
        expect(shouldShowAdultNotice({ relationship: 'Wife', age: 21 }, false)).toBe(true);
    });

    it('never shows the notice when consent is confirmed or still unknown', () => {
        expect(shouldShowAdultNotice(partner21, true)).toBe(false);
        expect(shouldShowAdultNotice(partner21, null)).toBe(false);
    });

    it('never shows the notice for non-partners, under-21s, or missing ages', () => {
        expect(shouldShowAdultNotice({ relationship: 'Best Friend', age: 30 }, false)).toBe(false);
        expect(shouldShowAdultNotice({ relationship: 'Boyfriend', age: 20 }, false)).toBe(false);
        expect(shouldShowAdultNotice({ relationship: 'Boyfriend' }, false)).toBe(false);
        expect(shouldShowAdultNotice(null, false)).toBe(false);
    });
});