import { extractMinAge } from './ageRatingExtractor.js';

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
  ['thejuneshop.com', 'The June Shop'],
  ['www.thejuneshop.com', 'The June Shop'],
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
  ['boldfit.com', 'Boldfit'],
  ['www.boldfit.com', 'Boldfit'],
  ['gonoise.com', 'Noise'],
  ['www.gonoise.com', 'Noise'],
  ['antesports.com', 'Ant Esports'],
  ['www.antesports.com', 'Ant Esports'],
  ['geniusbox.in', 'Genius Box'],
  ['www.geniusbox.in', 'Genius Box'],
  ['omgs.in', 'OMGS'],
  ['www.omgs.in', 'OMGS'],
  ['durexindia.com', 'Durex India'],
  ['www.durexindia.com', 'Durex India'],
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
    if (!MERCHANT_HOST_MAP.has(parsed.hostname.toLowerCase())) return false;
    // Require a specific non-search product path rather than bare store homepages or search query pages
    const path = parsed.pathname.toLowerCase();
    if (!path || path === '/') return false;
    if (path === '/s' || path === '/search' || path.startsWith('/search/')) return false;
    return true;
  } catch {
    return false;
  }
}

export function normalizeAvailability(rawAvailability, explicitInStock = undefined) {
  if (explicitInStock === false) return 'out_of_stock';
  const token = String(rawAvailability || '').trim().toLowerCase();
  if (
    token === 'out_of_stock' ||
    token === 'outofstock' ||
    token === 'sold_out' ||
    token === 'unavailable' ||
    token === 'discontinued'
  ) {
    return 'out_of_stock';
  }
  if (explicitInStock === true || token === 'in_stock' || token === 'instock' || token === 'now') {
    return 'in_stock';
  }
  return 'check_merchant';
}

export function isProductAvailable(product) {
  if (!product) return false;
  return normalizeAvailability(product.availability, product.inStock) !== 'out_of_stock';
}

export function isWithinMaxBudget(product, maxBudget) {
  if (typeof maxBudget !== 'number' || !Number.isFinite(maxBudget) || maxBudget <= 0) {
    return false;
  }
  if (
    product?.priceStatus === 'unavailable' ||
    typeof product?.price !== 'number' ||
    !Number.isFinite(product.price) ||
    product.price < 0
  ) {
    return false;
  }
  return product.price <= maxBudget;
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

function optionalIdentityValue(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function normalizedIdentityToken(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function getProductDeduplicationKeys(product) {
  const keys = [];
  const add = (prefix, value) => {
    if (value) keys.push(`${prefix}:${value}`);
  };
  const productIdentity =
    product?.productIdentity && typeof product.productIdentity === 'object'
      ? product.productIdentity
      : {};

  add('id', String(product?.id || '').trim().toLowerCase());

  let canonicalUrl = product?._dedupeKey;
  if (!canonicalUrl && typeof product?.productUrl === 'string') {
    try {
      const url = new URL(product.productUrl.trim());
      canonicalUrl = `${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
    } catch {
      canonicalUrl = '';
    }
  }
  add('url', String(canonicalUrl || '').trim().toLowerCase());

  const canonicalProductId = optionalIdentityValue(product?.canonicalProductId);
  add('canonical-product', canonicalProductId?.toLowerCase());

  const gtin = optionalIdentityValue(
    product?.gtin ||
    product?.ean ||
    product?.upc ||
    productIdentity.gtin ||
    productIdentity.ean ||
    productIdentity.upc
  );
  const normalizedGtin = gtin?.replace(/\D/g, '');
  if (normalizedGtin && [8, 12, 13, 14].includes(normalizedGtin.length)) {
    add('gtin', normalizedGtin);
  }

  const merchant = normalizedIdentityToken(product?.merchant);
  if (merchant) {
    for (const identifier of [product?.marketplaceId, product?.sourceProductId]) {
      const marketplaceId = optionalIdentityValue(identifier);
      if (marketplaceId) add('marketplace-id', `${merchant}:${marketplaceId.toLowerCase()}`);
    }
  }

  const brand = normalizedIdentityToken(product?.brand || productIdentity.brand);
  const model = normalizedIdentityToken(product?.model || productIdentity.model || product?.mpn || productIdentity.mpn);
  if (brand && model) add('brand-model', `${brand}:${model}`);
  const sku = normalizedIdentityToken(product?.sku || productIdentity.sku);
  if (brand && sku) add('brand-sku', `${brand}:${sku}`);

  add('title', normalizedIdentityToken(product?.title));
  return [...new Set(keys)];
}

export function normalizeProduct(raw) {
  if (!raw) {
    return null;
  }
  const title = String(raw.title || '').trim();
  if (!title || !isValidMerchantUrl(raw.productUrl)) return null;

  const cleanUrl = new URL(raw.productUrl.trim());
  const canonicalKey = `${cleanUrl.hostname.toLowerCase()}${cleanUrl.pathname.replace(/\/+$/, '')}`;
  const { imageUrl, imageType } = normalizeImageUrl(raw.imageUrl, raw.imageType);
  const images = normalizeProductImages(raw.images, imageUrl, imageType, raw.secondaryImageUrl);
  const productIdentity =
    raw.productIdentity && typeof raw.productIdentity === 'object' && !Array.isArray(raw.productIdentity)
      ? { ...raw.productIdentity }
      : null;
  const identityFields = {
    marketplaceId: optionalIdentityValue(raw.marketplaceId),
    sourceProductId: optionalIdentityValue(raw.sourceProductId),
    canonicalProductId: optionalIdentityValue(raw.canonicalProductId),
    brand: optionalIdentityValue(raw.brand || productIdentity?.brand),
    model: optionalIdentityValue(raw.model || productIdentity?.model),
    gtin: optionalIdentityValue(raw.gtin || productIdentity?.gtin),
    ean: optionalIdentityValue(raw.ean || productIdentity?.ean),
    upc: optionalIdentityValue(raw.upc || productIdentity?.upc),
    sku: optionalIdentityValue(raw.sku || productIdentity?.sku),
    mpn: optionalIdentityValue(raw.mpn || productIdentity?.mpn),
  };
  const availableIdentityFields = Object.fromEntries(
    Object.entries(identityFields).filter(([, value]) => value !== null)
  );

  return {
    id: String(raw.id || canonicalKey),
    title,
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
    priceStatus: raw.priceStatus || (typeof raw.price === 'number' ? 'indicative' : 'unavailable'),
    currency: raw.currency || 'INR',
    merchant: raw.merchant || inferMerchantFromUrl(raw.productUrl),
    productUrl: raw.productUrl.trim(),
    category: String(raw.category || 'Gift').trim(),
    ...availableIdentityFields,
    ...(productIdentity ? { productIdentity } : {}),
    interests: Array.isArray(raw.interests) ? raw.interests : [],
    genderTags: Array.isArray(raw.genderTags) ? raw.genderTags : [],
    personalityTags: Array.isArray(raw.personalityTags) ? raw.personalityTags : [],
    occasionTags: Array.isArray(raw.occasionTags) ? raw.occasionTags : [],
    relationshipTags: Array.isArray(raw.relationshipTags) ? raw.relationshipTags : [],
    giftingIntentTags: Array.isArray(raw.giftingIntentTags) ? raw.giftingIntentTags : [],
    // Unknown age suitability stays null. No default minimum or maximum age is invented.
    minAge: Number.isFinite(raw.minAge) ? raw.minAge : extractMinAge(`${raw.title ?? ''} ${raw.description ?? ''}`),
    availability: normalizeAvailability(raw.availability, raw.inStock),
    lastVerifiedAt: raw.lastVerifiedAt || null,
    source: raw.source ?? 'curated-catalogue',
    _dedupeKey: canonicalKey,
  };
}

export function normalizeAndFilterProducts(rawProducts, maxBudget) {
  const seenKeys = new Set();
  const result = [];
  const excludedCounts = {
    invalidLink: 0,
    outOfStock: 0,
    overBudget: 0,
    duplicate: 0,
  };

  for (const raw of rawProducts) {
    // 1. Separate valid product link check
    const normalized = normalizeProduct(raw);
    if (!normalized) {
      excludedCounts.invalidLink += 1;
      continue;
    }

    // 2. Separate availability check
    if (!isProductAvailable(normalized)) {
      excludedCounts.outOfStock += 1;
      continue;
    }

    // 3. Hard budget filter: exclude over-budget or unverified-price products
    if (!isWithinMaxBudget(normalized, maxBudget)) {
      excludedCounts.overBudget += 1;
      continue;
    }

    const dedupeKeys = getProductDeduplicationKeys(normalized);
    if (dedupeKeys.some((key) => seenKeys.has(key))) {
      excludedCounts.duplicate += 1;
      continue;
    }

    dedupeKeys.forEach((key) => seenKeys.add(key));

    const { _dedupeKey, ...cleanProduct } = normalized;
    result.push(cleanProduct);
  }

  result.excludedCounts = excludedCounts;
  return result;
}