const ALLOWED_MERCHANT_HOSTS = new Set([
  'amazon.in',
  'www.amazon.in',
  'amazon.com',
  'www.amazon.com',
  'amzn.in',
  'flipkart.com',
  'www.flipkart.com',
  'dl.flipkart.com',
]);

export function isValidMerchantUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_MERCHANT_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeProduct(raw) {
  if (!raw || !raw.title || !isValidMerchantUrl(raw.productUrl)) {
    return null;
  }

  const cleanUrl = new URL(raw.productUrl.trim());
  // Strip tracking query params when normalizing for deduplication
  const canonicalKey = `${cleanUrl.hostname.toLowerCase()}${cleanUrl.pathname.replace(/\/+$/, '')}`;

  return {
    id: String(raw.id || canonicalKey),
    title: String(raw.title).trim(),
    description: String(raw.description || '').trim(),
    imageUrl: String(raw.imageUrl || '/assets/gifts/audio-tech.svg').trim(),
    price: typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : null,
    priceStatus: raw.priceStatus || (typeof raw.price === 'number' ? 'verified' : 'unavailable'),
    currency: raw.currency || 'INR',
    merchant: raw.merchant || (cleanUrl.hostname.includes('flipkart') ? 'Flipkart' : 'Amazon'),
    productUrl: raw.productUrl.trim(),
    category: String(raw.category || 'Gift').trim(),
    interests: Array.isArray(raw.interests) ? raw.interests : [],
    personalityTags: Array.isArray(raw.personalityTags) ? raw.personalityTags : [],
    occasionTags: Array.isArray(raw.occasionTags) ? raw.occasionTags : [],
    minAge: typeof raw.minAge === 'number' ? raw.minAge : 0,
    maxAge: typeof raw.maxAge === 'number' ? raw.maxAge : 120,
    availability: raw.availability || 'check_merchant',
    lastVerifiedAt: raw.lastVerifiedAt || null,
    source: raw.source || 'curated-catalogue',
    _dedupeKey: canonicalKey,
  };
}

export function normalizeAndFilterProducts(rawProducts, maxBudget) {
  const seenKeys = new Set();
  const seenTitles = new Set();
  const result = [];

  for (const raw of rawProducts) {
    const normalized = normalizeProduct(raw);
    if (!normalized) continue;

    // Exclude products exceeding maxBudget when price is known
    if (normalized.price !== null && normalized.price > maxBudget) {
      continue;
    }

    const titleKey = normalized.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenKeys.has(normalized._dedupeKey) || seenTitles.has(titleKey)) {
      continue;
    }

    seenKeys.add(normalized._dedupeKey);
    seenTitles.add(titleKey);

    const { _dedupeKey, ...cleanProduct } = normalized;
    result.push(cleanProduct);
  }

  return result;
}

