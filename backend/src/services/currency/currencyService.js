const FRANKFURTER_BASE_URL = 'https://api.frankfurter.dev/v1';
const RATES_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const CURRENCIES_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const FETCH_TIMEOUT_MS = 5000;

export const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'IDR', 'VND', 'HUF', 'ISK']);

export const CURATED_CURRENCY_METADATA = {
  INR: { name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳', decimals: 0 },
  USD: { name: 'US Dollar', symbol: '$', flag: '🇺🇸', decimals: 2 },
  GBP: { name: 'British Pound', symbol: '£', flag: '🇬🇧', decimals: 2 },
  EUR: { name: 'Euro', symbol: '€', flag: '🇪🇺', decimals: 2 },
  CAD: { name: 'Canadian Dollar', symbol: 'CA$', flag: '🇨🇦', decimals: 2 },
  AUD: { name: 'Australian Dollar', symbol: 'A$', flag: '🇦🇺', decimals: 2 },
  AED: { name: 'UAE Dirham', symbol: 'AED', flag: '🇦🇪', decimals: 2 },
  SGD: { name: 'Singapore Dollar', symbol: 'S$', flag: '🇸🇬', decimals: 2 },
  JPY: { name: 'Japanese Yen', symbol: '¥', flag: '🇯🇵', decimals: 0 },
  CHF: { name: 'Swiss Franc', symbol: 'CHF', flag: '🇨🇭', decimals: 2 },
  NZD: { name: 'New Zealand Dollar', symbol: 'NZ$', flag: '🇳🇿', decimals: 2 },
  CNY: { name: 'Chinese Yuan', symbol: '¥', flag: '🇨🇳', decimals: 2 },
  HKD: { name: 'Hong Kong Dollar', symbol: 'HK$', flag: '🇭🇰', decimals: 2 },
  KRW: { name: 'South Korean Won', symbol: '₩', flag: '🇰🇷', decimals: 0 },
  MYR: { name: 'Malaysian Ringgit', symbol: 'RM', flag: '🇲🇾', decimals: 2 },
  THB: { name: 'Thai Baht', symbol: '฿', flag: '🇹🇭', decimals: 2 },
  PHP: { name: 'Philippine Peso', symbol: '₱', flag: '🇵🇭', decimals: 2 },
  IDR: { name: 'Indonesian Rupiah', symbol: 'Rp', flag: '🇮🇩', decimals: 0 },
  BRL: { name: 'Brazilian Real', symbol: 'R$', flag: '🇧🇷', decimals: 2 },
  MXN: { name: 'Mexican Peso', symbol: 'MX$', flag: '🇲🇽', decimals: 2 },
  ZAR: { name: 'South African Rand', symbol: 'R', flag: '🇿🇦', decimals: 2 },
  SEK: { name: 'Swedish Krona', symbol: 'kr', flag: '🇸🇪', decimals: 2 },
  NOK: { name: 'Norwegian Krone', symbol: 'kr', flag: '🇳🇴', decimals: 2 },
  DKK: { name: 'Danish Krone', symbol: 'kr', flag: '🇩🇰', decimals: 2 },
  PLN: { name: 'Polish Złoty', symbol: 'zł', flag: '🇵🇱', decimals: 2 },
  TRY: { name: 'Turkish Lira', symbol: '₺', flag: '🇹🇷', decimals: 2 },
  SAR: { name: 'Saudi Riyal', symbol: 'SAR', flag: '🇸🇦', decimals: 2 },
};

let ratesCache = {
  base: 'INR',
  date: null,
  fetchedAt: 0,
  rates: null,
};

let currenciesCache = {
  fetchedAt: 0,
  map: null,
};

export function resetCurrencyCacheForTests() {
  ratesCache = { base: 'INR', date: null, fetchedAt: 0, rates: null };
  currenciesCache = { fetchedAt: 0, map: null };
}

export function buildCurrencyList(dynamicMap = null) {
  const mergedCodes = new Set([
    ...Object.keys(CURATED_CURRENCY_METADATA),
    ...(dynamicMap ? Object.keys(dynamicMap) : []),
  ]);

  return Array.from(mergedCodes)
    .filter((code) => /^[A-Z]{3}$/.test(code))
    .map((code) => {
      const meta = CURATED_CURRENCY_METADATA[code];
      const dynamicName = dynamicMap?.[code];
      return {
        code,
        name: meta?.name || dynamicName || code,
        symbol: meta?.symbol || code,
        flag: meta?.flag || '🌐',
        decimals: meta?.decimals ?? (ZERO_DECIMAL_CURRENCIES.has(code) ? 0 : 2),
      };
    })
    .sort((a, b) => {
      if (a.code === 'INR') return -1;
      if (b.code === 'INR') return 1;
      const aCurated = a.code in CURATED_CURRENCY_METADATA ? 0 : 1;
      const bCurated = b.code in CURATED_CURRENCY_METADATA ? 0 : 1;
      if (aCurated !== bCurated) return aCurated - bCurated;
      return a.code.localeCompare(b.code);
    });
}

async function fetchJsonWithTimeout(url, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Frankfurter API HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function getSupportedCurrencies({ fetchImpl = fetch } = {}) {
  const now = Date.now();
  if (currenciesCache.map && now - currenciesCache.fetchedAt < CURRENCIES_CACHE_TTL_MS) {
    return buildCurrencyList(currenciesCache.map);
  }

  try {
    const data = await fetchJsonWithTimeout(`${FRANKFURTER_BASE_URL}/currencies`, fetchImpl);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      currenciesCache = { fetchedAt: now, map: data };
      return buildCurrencyList(data);
    }
  } catch {
    // Fall back to stale cache or curated metadata
  }

  return buildCurrencyList(currenciesCache.map);
}

export async function getExchangeRates({ base = 'INR', fetchImpl = fetch } = {}) {
  const normalizedBase = String(base || 'INR').trim().toUpperCase() || 'INR';
  const now = Date.now();

  if (
    ratesCache.rates &&
    ratesCache.base === normalizedBase &&
    now - ratesCache.fetchedAt < RATES_CACHE_TTL_MS
  ) {
    const currencies = await getSupportedCurrencies({ fetchImpl });
    return {
      base: ratesCache.base,
      date: ratesCache.date,
      fetchedAt: new Date(ratesCache.fetchedAt).toISOString(),
      stale: false,
      ratesAvailable: true,
      rates: { [normalizedBase]: 1, ...ratesCache.rates },
      currencies,
    };
  }

  try {
    const [ratePayload, currencies] = await Promise.all([
      fetchJsonWithTimeout(
        `${FRANKFURTER_BASE_URL}/latest?base=${encodeURIComponent(normalizedBase)}`,
        fetchImpl
      ),
      getSupportedCurrencies({ fetchImpl }),
    ]);

    if (!ratePayload || typeof ratePayload.rates !== 'object') {
      throw new Error('Invalid Frankfurter rates payload');
    }

    const rates = { [normalizedBase]: 1, ...ratePayload.rates };
    ratesCache = {
      base: normalizedBase,
      date: ratePayload.date || new Date(now).toISOString().slice(0, 10),
      fetchedAt: now,
      rates,
    };

    return {
      base: ratesCache.base,
      date: ratesCache.date,
      fetchedAt: new Date(ratesCache.fetchedAt).toISOString(),
      stale: false,
      ratesAvailable: true,
      rates,
      currencies,
    };
  } catch {
    const currencies = buildCurrencyList(currenciesCache.map);
    if (ratesCache.rates && ratesCache.base === normalizedBase) {
      return {
        base: ratesCache.base,
        date: ratesCache.date,
        fetchedAt: new Date(ratesCache.fetchedAt).toISOString(),
        stale: true,
        ratesAvailable: true,
        rates: { [normalizedBase]: 1, ...ratesCache.rates },
        currencies,
      };
    }

    return {
      base: normalizedBase,
      date: null,
      fetchedAt: null,
      stale: true,
      ratesAvailable: false,
      rates: { [normalizedBase]: 1 },
      currencies,
    };
  }
}
