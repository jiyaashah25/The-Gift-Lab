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

const FALLBACK_PLACEHOLDER_IMAGE = '/assets/gifts/placeholder.svg';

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

export function normalizeImageUrl(rawImageUrl, explicitImageType = undefined) {
  if (typeof rawImageUrl === 'string') {
    const trimmed = rawImageUrl.trim();
    if (trimmed.startsWith('/assets/')) {
      return {
        imageUrl: trimmed,
        imageType: explicitImageType || (trimmed.includes('placeholder') ? 'placeholder' : 'category-illustration'),
      };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        // Upgrade HTTP marketplace image URLs to HTTPS to prevent mixed-content blocking
        parsed.protocol = 'https:';
        return {
          imageUrl: parsed.toString(),
          imageType: explicitImageType || 'marketplace',
        };
      }
    } catch {
      // Fall through to placeholder
    }
  }

  return {
    imageUrl: FALLBACK_PLACEHOLDER_IMAGE,
    imageType: 'placeholder',
  };
}

export function normalizeProduct(raw) {
  if (!raw || !raw.title || !isValidMerchantUrl(raw.productUrl)) {
    return null;
  }

  const cleanUrl = new URL(raw.productUrl.trim());
  const canonicalKey = `${cleanUrl.hostname.toLowerCase()}${cleanUrl.pathname.replace(/\/+$/, '')}`;
  const { imageUrl, imageType } = normalizeImageUrl(raw.imageUrl, raw.imageType);

  return {
    id: String(raw.id || canonicalKey),
    title: String(raw.title).trim(),
    description: String(raw.description || '').trim(),
    imageUrl,
    imageType,
    price: typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : null,
    priceStatus: raw.priceStatus || (typeof raw.price === 'number' ? 'verified' : 'unavailable'),
    currency: raw.currency || 'INR',
    merchant: raw.merchant || (cleanUrl.hostname.includes('flipkart') ? 'Flipkart' : 'Amazon'),
    productUrl: raw.productUrl.trim(),
    category: String(raw.category || 'Gift').trim(),
    interests: Array.isArray(raw.interests) ? raw.interests : [],
    personalityTags: Array.isArray(raw.personalityTags) ? raw.personalityTags : [],
    occasionTags: Array.isArray(raw.occasionTags) ? raw.occasionTags : [],
    relationshipTags: Array.isArray(raw.relationshipTags) ? raw.relationshipTags : [],
    minAge: typeof raw.minAge === 'number' ? raw.minAge : 0,
    maxAge: typeof raw.maxAge === 'number' ? raw.maxAge : 120,
    availability: raw.availability || 'check_merchant',
    lastVerifiedAt: raw.lastVerifiedAt || null,
    source: raw.source || 'curated-catalogue',
    _dedupeKey: canonicalKey,
  };
}

export function normalizeAndFilterProducts(rawProducts, maxBudget) {
  const seenIds = new Set();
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

    const idKey = normalized.id.toLowerCase();
    const titleKey = normalized.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenIds.has(idKey) || seenKeys.has(normalized._dedupeKey) || seenTitles.has(titleKey)) {
      continue;
    }

    seenIds.add(idKey);
    seenKeys.add(normalized._dedupeKey);
    seenTitles.add(titleKey);

    const { _dedupeKey, ...cleanProduct } = normalized;
    result.push(cleanProduct);
  }

  return result;
}
