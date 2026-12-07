const MERCHANT_HOST_MAP = new Map([
  ['amazon.in', 'Amazon'],
  ['www.amazon.in', 'Amazon'],
  ['amazon.com', 'Amazon'],
  ['www.amazon.com', 'Amazon'],
  ['amzn.in', 'Amazon'],
  ['flipkart.com', 'Flipkart'],
  ['www.flipkart.com', 'Flipkart'],
  ['dl.flipkart.com', 'Flipkart'],
  ['myntra.com', 'Myntra'],
  ['www.myntra.com', 'Myntra'],
  ['nykaa.com', 'Nykaa'],
  ['www.nykaa.com', 'Nykaa'],
  ['ajio.com', 'Ajio'],
  ['www.ajio.com', 'Ajio'],
  ['croma.com', 'Croma'],
  ['www.croma.com', 'Croma'],
  ['decathlon.in', 'Decathlon'],
  ['www.decathlon.in', 'Decathlon'],
  ['tatacliq.com', 'Tata CLiQ'],
  ['www.tatacliq.com', 'Tata CLiQ'],
  ['fnp.com', 'Ferns N Petals'],
  ['www.fnp.com', 'Ferns N Petals'],
  ['igp.com', 'IGP'],
  ['www.igp.com', 'IGP'],
  ['chumbak.com', 'Chumbak'],
  ['www.chumbak.com', 'Chumbak'],
  ['boat-lifestyle.com', 'boAt'],
  ['www.boat-lifestyle.com', 'boAt'],
  ['giva.co', 'GIVA'],
  ['www.giva.co', 'GIVA'],
  ['crossword.in', 'Crossword'],
  ['www.crossword.in', 'Crossword'],
  ['hamleys.in', 'Hamleys'],
  ['www.hamleys.in', 'Hamleys'],
  ['pepperfry.com', 'Pepperfry'],
  ['www.pepperfry.com', 'Pepperfry'],
  ['ugaoo.com', 'Ugaoo'],
  ['www.ugaoo.com', 'Ugaoo'],
  ['vahdam.in', 'Vahdam'],
  ['www.vahdam.in', 'Vahdam'],
  ['headsupfortails.com', 'Heads Up For Tails'],
  ['www.headsupfortails.com', 'Heads Up For Tails'],
  ['lego.com', 'LEGO'],
  ['www.lego.com', 'LEGO'],
  ['meesho.com', 'Meesho'],
  ['www.meesho.com', 'Meesho'],
  ['westside.com', 'Westside'],
  ['www.westside.com', 'Westside'],
  ['hm.com', 'H&M'],
  ['www.hm.com', 'H&M'],
  ['www2.hm.com', 'H&M'],
  ['tirabeauty.com', 'Tira'],
  ['www.tirabeauty.com', 'Tira'],
  ['savana.com', 'Savana'],
  ['www.savana.com', 'Savana'],
  ['bluetokaicoffee.com', 'Blue Tokai'],
  ['www.bluetokaicoffee.com', 'Blue Tokai'],
  ['sleepyowl.co', 'Sleepy Owl'],
  ['www.sleepyowl.co', 'Sleepy Owl'],
  ['snitch.co.in', 'Snitch'],
  ['www.snitch.co.in', 'Snitch'],
  ['mokobara.com', 'Mokobara'],
  ['www.mokobara.com', 'Mokobara'],
  ['bombayshavingcompany.com', 'Bombay Shaving Company'],
  ['www.bombayshavingcompany.com', 'Bombay Shaving Company'],
  ['mamaearth.in', 'Mamaearth'],
  ['www.mamaearth.in', 'Mamaearth'],
]);

export const SUPPORTED_MERCHANTS = [...new Set(MERCHANT_HOST_MAP.values()), 'Curated'];

const FALLBACK_PLACEHOLDER_IMAGE = '/assets/gifts/placeholder.svg';

export function inferMerchantFromUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return 'Curated';
  try {
    const parsed = new URL(rawUrl.trim());
    return MERCHANT_HOST_MAP.get(parsed.hostname.toLowerCase()) || 'Curated';
  } catch {
    return 'Curated';
  }
}

export function isValidMerchantUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return MERCHANT_HOST_MAP.has(parsed.hostname.toLowerCase());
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

function normalizeGalleryUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeProductImages(rawImages, primaryImageUrl, primaryImageType, rawSecondaryUrl) {
  if (primaryImageType !== 'marketplace') {
    return [primaryImageUrl];
  }

  const ordered = [primaryImageUrl];
  if (Array.isArray(rawImages)) {
    for (const entry of rawImages) {
      const candidate = typeof entry === 'string' ? entry : entry?.src || entry?.url;
      const clean = normalizeGalleryUrl(candidate);
      if (clean) ordered.push(clean);
    }
  }

  const cleanSecondary = normalizeGalleryUrl(rawSecondaryUrl);
  if (cleanSecondary) ordered.push(cleanSecondary);

  return [...new Set(ordered)].slice(0, 6);
}

export function normalizeProduct(raw) {
  if (!raw || !raw.title || !isValidMerchantUrl(raw.productUrl)) {
    return null;
  }

  const cleanUrl = new URL(raw.productUrl.trim());
  const canonicalKey = `${cleanUrl.hostname.toLowerCase()}${cleanUrl.pathname.replace(/\/+$/, '')}`;
  const { imageUrl, imageType } = normalizeImageUrl(raw.imageUrl, raw.imageType);
  const images = normalizeProductImages(raw.images, imageUrl, imageType, raw.secondaryImageUrl);

  return {
    id: String(raw.id || canonicalKey),
    title: String(raw.title).trim(),
    description: String(raw.description || '').trim(),
    imageUrl,
    imageType,
    price: typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : null,
    compareAtPrice:
      typeof raw.compareAtPrice === 'number' && Number.isFinite(raw.compareAtPrice) ? raw.compareAtPrice : null,
    discountPercent:
      typeof raw.discountPercent === 'number' && Number.isFinite(raw.discountPercent) ? raw.discountPercent : null,
    secondaryImageUrl: images[1] || null,
    images,
    priceStatus: raw.priceStatus || (typeof raw.price === 'number' ? 'verified' : 'unavailable'),
    currency: raw.currency || 'INR',
    merchant: raw.merchant || inferMerchantFromUrl(raw.productUrl),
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
