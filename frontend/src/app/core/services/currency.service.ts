import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrencyOption } from '../models/gift.models';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

const CURRENCY_STORAGE_KEY = 'the-gift-lab:preferred-currency:v1';

const DEFAULT_CURRENCIES: CurrencyOption[] = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳', decimals: 0 },
  { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', flag: '🇬🇧', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', flag: '🇨🇦', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', flag: '🇦🇺', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', flag: '🇦🇪', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', flag: '🇸🇬', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', flag: '🇯🇵', decimals: 0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', flag: '🇨🇭', decimals: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', flag: '🇳🇿', decimals: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', flag: '🇨🇳', decimals: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', flag: '🇭🇰', decimals: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', flag: '🇰🇷', decimals: 0 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', flag: '🇲🇾', decimals: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', flag: '🇹🇭', decimals: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', flag: '🇵🇭', decimals: 2 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', flag: '🇮🇩', decimals: 0 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', flag: '🇧🇷', decimals: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', flag: '🇲🇽', decimals: 2 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', flag: '🇿🇦', decimals: 2 },
];

export interface ConvertedPriceResult {
  amount: number | null;
  currency: string;
  isConverted: boolean;
  rateUnavailable: boolean;
}

export interface FormattedPriceDisplay {
  displayText: string;
  originalText: string | null;
  isConverted: boolean;
  rateUnavailable: boolean;
  convertedAmount: number | null;
}

@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly selectedCurrency = signal<string>(this.loadStoredCurrency());
  readonly currencies = signal<CurrencyOption[]>(DEFAULT_CURRENCIES);
  readonly rates = signal<Record<string, number>>({ INR: 1 });
  readonly ratesAvailable = signal<boolean>(true);
  readonly ratesStale = signal<boolean>(false);
  readonly ratesDate = signal<string | null>(null);

  readonly selectedCurrencyOption = computed<CurrencyOption>(() => {
    const code = this.selectedCurrency();
    return (
      this.currencies().find((c) => c.code === code) || {
        code,
        name: code,
        symbol: code,
        flag: '🌐',
        decimals: 2,
      }
    );
  });

  private ratesLoaded = false;

  constructor() {
    this.ensureRatesLoaded();
  }

  ensureRatesLoaded(): void {
    if (this.ratesLoaded || typeof this.api?.getExchangeRates !== 'function') return;
    this.ratesLoaded = true;
    this.api.getExchangeRates('INR').subscribe({
      next: (payload) => {
        if (payload.currencies?.length) {
          this.currencies.set(payload.currencies);
        }
        this.rates.set({ INR: 1, ...(payload.rates || {}) });
        this.ratesAvailable.set(payload.ratesAvailable !== false);
        this.ratesStale.set(Boolean(payload.stale));
        this.ratesDate.set(payload.date ?? null);
      },
      error: () => {
        this.ratesLoaded = false;
        this.ratesAvailable.set(false);
        this.ratesStale.set(true);
      },
    });
  }

  applyProfileCurrency(code: string | null | undefined): void {
    const normalized = this.normalizeCode(code);
    if (normalized) {
      this.selectedCurrency.set(normalized);
      this.saveStoredCurrency(normalized);
    }
  }

  async setCurrency(code: string, persistRemote = true): Promise<void> {
    const normalized = this.normalizeCode(code);
    if (!normalized) return;

    this.selectedCurrency.set(normalized);
    this.saveStoredCurrency(normalized);
    this.ensureRatesLoaded();

    if (persistRemote && this.auth.isAuthenticated()) {
      try {
        await firstValueFrom(this.api.updateMyProfile({ preferredCurrency: normalized }));
      } catch {
        // Non-blocking: local preference still updates immediately
      }
    }
  }

  getDecimals(code: string): number {
    const match = this.currencies().find((c) => c.code === code);
    if (match) return match.decimals;
    if (['JPY', 'KRW', 'IDR', 'VND', 'HUF', 'ISK'].includes(code)) return 0;
    if (code === 'INR') return 0;
    return 2;
  }

  convert(
    amount: number | null | undefined,
    fromCurrency = 'INR',
    toCurrency = this.selectedCurrency()
  ): ConvertedPriceResult {
    if (amount === null || amount === undefined || !Number.isFinite(amount)) {
      return { amount: null, currency: fromCurrency, isConverted: false, rateUnavailable: false };
    }

    const from = this.normalizeCode(fromCurrency) || 'INR';
    const to = this.normalizeCode(toCurrency) || 'INR';

    if (from === to) {
      return {
        amount: this.roundForCurrency(amount, to),
        currency: to,
        isConverted: false,
        rateUnavailable: false,
      };
    }

    const rateMap = this.rates();
    const fromRate = rateMap[from];
    const toRate = rateMap[to];

    if (!this.ratesAvailable() || !fromRate || !toRate) {
      return {
        amount: this.roundForCurrency(amount, from),
        currency: from,
        isConverted: false,
        rateUnavailable: true,
      };
    }

    const converted = (amount / fromRate) * toRate;
    return {
      amount: this.roundForCurrency(converted, to),
      currency: to,
      isConverted: true,
      rateUnavailable: false,
    };
  }

  convertToInr(amount: number, fromCurrency = this.selectedCurrency()): number {
    if (!Number.isFinite(amount)) return 0;
    const from = this.normalizeCode(fromCurrency) || 'INR';
    if (from === 'INR') return Math.round(amount);

    const fromRate = this.rates()[from];
    if (!this.ratesAvailable() || !fromRate) {
      return Math.round(amount);
    }
    return Math.round(amount / fromRate);
  }

  format(amount: number | null | undefined, currencyCode = this.selectedCurrency()): string {
    if (amount === null || amount === undefined || !Number.isFinite(amount)) {
      return '';
    }
    const code = this.normalizeCode(currencyCode) || 'INR';
    const decimals = this.getDecimals(code);
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(amount);
    } catch {
      const symbol = this.currencies().find((c) => c.code === code)?.symbol || code;
      return `${symbol}${amount.toFixed(decimals)}`;
    }
  }

  formatProductPrice(
    price: number | null | undefined,
    originalCurrency = 'INR'
  ): FormattedPriceDisplay {
    if (price === null || price === undefined || !Number.isFinite(price)) {
      return {
        displayText: '',
        originalText: null,
        isConverted: false,
        rateUnavailable: false,
        convertedAmount: null,
      };
    }

    const origCode = this.normalizeCode(originalCurrency) || 'INR';
    const converted = this.convert(price, origCode, this.selectedCurrency());

    if (converted.isConverted && converted.amount !== null) {
      return {
        displayText: this.format(converted.amount, converted.currency),
        originalText: this.format(price, origCode),
        isConverted: true,
        rateUnavailable: false,
        convertedAmount: converted.amount,
      };
    }

    return {
      displayText: this.format(price, origCode),
      originalText: null,
      isConverted: false,
      rateUnavailable: converted.rateUnavailable,
      convertedAmount: price,
    };
  }

  private roundForCurrency(value: number, code: string): number {
    const decimals = this.getDecimals(code);
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
  }

  private normalizeCode(code: string | null | undefined): string | null {
    if (!code) return null;
    const trimmed = String(code).trim().toUpperCase();
    return /^[A-Z]{3}$/.test(trimmed) ? trimmed : null;
  }

  private loadStoredCurrency(): string {
    if (typeof window === 'undefined') return 'INR';
    try {
      const stored = window.localStorage?.getItem(CURRENCY_STORAGE_KEY);
      return this.normalizeCode(stored) || 'INR';
    } catch {
      return 'INR';
    }
  }

  private saveStoredCurrency(code: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage?.setItem(CURRENCY_STORAGE_KEY, code);
    } catch {
      // Ignore storage errors
    }
  }
}
