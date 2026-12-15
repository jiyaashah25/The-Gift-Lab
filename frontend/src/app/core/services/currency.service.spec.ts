import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { CurrencyService } from './currency.service';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

describe('CurrencyService', () => {
  let service: CurrencyService;
  let apiSpy: {
    getExchangeRates: ReturnType<typeof vi.fn>;
    getMyProfile: ReturnType<typeof vi.fn>;
    updateMyProfile: ReturnType<typeof vi.fn>;
  };
  let mockAuth: {
    user: ReturnType<typeof signal<{ uid: string } | null>>;
    authReady: ReturnType<typeof signal<boolean>>;
    isAuthenticated: () => boolean;
  };

  beforeEach(() => {
    window.localStorage.clear();
    apiSpy = {
      getExchangeRates: vi.fn(() =>
        of({
          base: 'INR',
          date: '2026-12-15',
          fetchedAt: '2026-12-15T05:00:00.000Z',
          stale: false,
          ratesAvailable: true,
          rates: {
            INR: 1,
            USD: 0.012,
            GBP: 0.0095,
            EUR: 0.011,
            AUD: 0.018,
            JPY: 1.8,
          },
          currencies: [
            { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳', decimals: 0 },
            { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸', decimals: 2 },
            { code: 'GBP', name: 'British Pound', symbol: '£', flag: '🇬🇧', decimals: 2 },
            { code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺', decimals: 2 },
            { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', flag: '🇦🇺', decimals: 2 },
            { code: 'JPY', name: 'Japanese Yen', symbol: '¥', flag: '🇯🇵', decimals: 0 },
          ],
        })
      ),
      getMyProfile: vi.fn(() => of({ preferredCurrency: 'GBP' })),
      updateMyProfile: vi.fn(() => of({ preferredCurrency: 'EUR' })),
    };

    mockAuth = {
      user: signal<{ uid: string } | null>(null),
      authReady: signal(true),
      isAuthenticated: () => mockAuth.user() !== null,
    };

    TestBed.configureTestingModule({
      providers: [
        CurrencyService,
        { provide: ApiService, useValue: apiSpy },
        { provide: AuthService, useValue: mockAuth },
      ],
    });
    service = TestBed.inject(CurrencyService);
  });

  it('converts INR product prices across USD, GBP, EUR, AUD, and zero-decimal JPY', async () => {
    await service.setCurrency('USD', false);
    const usd = service.formatProductPrice(1000, 'INR');
    expect(usd.isConverted).toBe(true);
    expect(usd.convertedAmount).toBe(12);
    expect(usd.originalText).toContain('1,000');

    await service.setCurrency('GBP', false);
    expect(service.convert(1000, 'INR').amount).toBe(9.5);

    await service.setCurrency('EUR', false);
    expect(service.convert(1000, 'INR').amount).toBe(11);

    await service.setCurrency('AUD', false);
    expect(service.convert(1000, 'INR').amount).toBe(18);

    await service.setCurrency('JPY', false);
    expect(service.convert(1000, 'INR').amount).toBe(1800);
  });

  it('converts budgets back to INR and falls back to original price when rates are unavailable', async () => {
    await service.setCurrency('USD', false);
    expect(service.convertToInr(12)).toBe(1000);

    service.ratesAvailable.set(false);
    const fallback = service.formatProductPrice(1500, 'INR');
    expect(fallback.isConverted).toBe(false);
    expect(fallback.rateUnavailable).toBe(true);
    expect(fallback.convertedAmount).toBe(1500);
  });

  it('persists guest currency locally and syncs authenticated user preference to profile', async () => {
    await service.setCurrency('AUD');
    expect(window.localStorage.getItem('the-gift-lab:preferred-currency:v1')).toBe('AUD');
    expect(apiSpy.updateMyProfile).not.toHaveBeenCalled();

    mockAuth.user.set({ uid: 'u-1' });
    await service.setCurrency('EUR');
    expect(apiSpy.updateMyProfile).toHaveBeenCalledWith({ preferredCurrency: 'EUR' });
  });
});
