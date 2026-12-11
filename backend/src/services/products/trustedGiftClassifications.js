/**
 * Trusted, reviewed gift classifications used for romantic and intimate eligibility.
 *
 * A classification applies only when ALL of these match the product being evaluated:
 * - id:        the stable product ID that was reviewed
 * - merchant:  the merchant the product was reviewed under (exact match)
 * - productUrl: the canonical HTTPS product-detail URL. Host and path must match exactly.
 *              Query strings, fragments and trailing slashes are ignored. Plain HTTP, other
 *              protocols and invalid URLs never match.
 * - source:    one of the sources listed for THIS product in expectedSources. There is no
 *              global list of sources that every product may use.
 *
 * Matching on ID alone is not enough. A live feed, Firestore document or other product that reuses
 * an ID but differs in merchant, URL or source does not inherit the classification.
 *
 * Only entries in this map are trusted. Titles, descriptions, categories, derived giftingIntentTags,
 * personality or relationship tags, product-level flags and Gemini output never classify a product.
 *
 * Entry fields:
 * - isRomantic:       explicit, reviewed romantic relevance. Required for Valentine's Day.
 * - isIntimate:       intimate product. Requires exact age >= 21 and Boyfriend, Girlfriend, Husband or Wife.
 * - expectedSources:  the exact sources this product may come from (see REVIEWED_CATALOGUE_SOURCES).
 * - basis:            human-readable reason for the classification, kept for review.
 * - reviewedAt:       review date (YYYY-MM-DD).
 */

// Sources a reviewed catalogue product may legitimately carry. A product lists only the subset it needs.
// Undefined source is treated as 'curated-catalogue', matching the product normaliser.
export const REVIEWED_CATALOGUE_SOURCES = Object.freeze([
  'curated-catalogue',
  'firestore-curated',
  'shopify-storefront-api',
]);

/**
 * Canonical identity for a product-detail URL.
 * - Only non-empty strings are accepted; anything else returns null.
 * - Only HTTPS is accepted. Credentials (username or password) are rejected.
 * - Hostname is lowercased. Pathname case is preserved exactly.
 * - A non-default port is part of the identity.
 * - Query strings and fragments are ignored. Trailing slashes are removed.
 */
export function canonicalProductUrlKey(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  const host = url.port
    ? `${url.hostname.toLowerCase()}:${url.port}`
    : url.hostname.toLowerCase();
  const path = url.pathname.replace(/\/+$/, '');
  return `https://${host}${path}`;
}

/**
 * Builds a classification entry whose identity is taken from the reviewed product itself.
 * Throws if the URL is not a valid HTTPS URL, or if expectedSources is missing, empty or unrecognised.
 */
export function classificationForProduct(
  product,
  { isRomantic = false, isIntimate = false, expectedSources, basis, reviewedAt }
) {
  const canonicalUrlKey = canonicalProductUrlKey(product.productUrl);
  if (!canonicalUrlKey) {
    throw new Error(`Trusted classification requires a valid HTTPS product URL for ${product.id}`);
  }
  if (!Array.isArray(expectedSources) || expectedSources.length === 0) {
    throw new Error(`Trusted classification for ${product.id} must list expectedSources`);
  }
  for (const source of expectedSources) {
    if (!REVIEWED_CATALOGUE_SOURCES.includes(source)) {
      throw new Error(`Unrecognised source "${source}" for trusted classification ${product.id}`);
    }
  }
  return {
    id: product.id,
    merchant: product.merchant,
    canonicalUrlKey,
    expectedSources: [...new Set(expectedSources)],
    isRomantic,
    isIntimate,
    basis,
    reviewedAt,
  };
}

const CURATED_ONLY = ['curated-catalogue', 'firestore-curated'];

const REVIEWED_RING = {
  id: 'shopify-giva-8844405670050',
  merchant: 'GIVA',
  productUrl: 'https://www.giva.co/products/dual-tone-heart-silver-couple-ring',
};

const REVIEWED_CUPID_ARROW = {
  id: 'curated-giva-silver-cupid-arrow-couple-bands',
  merchant: 'GIVA',
  productUrl: 'https://www.giva.co/products/silver-cupid-arrow-couple-bands',
};

const REVIEWED_COUPLE_PHOTO_BOOK = {
  id: 'curated-june-shop-couples-anniversary-photo-book',
  merchant: 'The June Shop',
  productUrl: 'https://thejuneshop.com/products/couples-anniversary-photo-book',
};

const REVIEWED_TURN_ON_GAME = {
  id: 'curated-durex-turn-on-couples-card-game',
  merchant: 'Durex India',
  productUrl: 'https://www.durexindia.com/products/durex-turn-on-card-game',
};

const REVIEWED_LIGHTS_OFF_MASK = {
  id: 'curated-durex-lights-off-eye-mask',
  merchant: 'Durex India',
  productUrl: 'https://www.durexindia.com/products/durex-lights-off-eye-mask',
};

const REVIEWED_POSITIONS_OF_PLAY = {
  id: 'curated-durex-positions-of-play-card-game',
  merchant: 'Durex India',
  productUrl: 'https://www.durexindia.com/products/durex-positions-of-play-card-game',
};

export const TRUSTED_GIFT_CLASSIFICATIONS = new Map([
  [
    REVIEWED_RING.id,
    classificationForProduct(REVIEWED_RING, {
      isRomantic: true,
      isIntimate: false,
      // Catalogue record is a storefront-feed product; Firestore keeps that source.
      expectedSources: ['shopify-storefront-api'],
      basis:
        'Couple ring for partners: catalogue relationship tag is Partner only and the product is described as made for love.',
      reviewedAt: '2026-12-09',
    }),
  ],
  [
    REVIEWED_COUPLE_PHOTO_BOOK.id,
    classificationForProduct(REVIEWED_COUPLE_PHOTO_BOOK, {
      isRomantic: true,
      isIntimate: false,
      expectedSources: CURATED_ONLY,
      basis:
        'The merchant presents this as a personalised couples and anniversary photo album for shared moments and milestones; classified as romantic and photography-relevant, not intimate.',
      reviewedAt: '2026-12-10',
    }),
  ],
  [
    REVIEWED_CUPID_ARROW.id,
    classificationForProduct(REVIEWED_CUPID_ARROW, {
      isRomantic: true,
      isIntimate: false,
      expectedSources: CURATED_ONLY,
      basis:
        'GIVA official product page describes matching couple bands as representing how partners fit together; classified as romantic couple jewellery, not intimate.',
      reviewedAt: '2026-12-10',
    }),
  ],
  [
    REVIEWED_TURN_ON_GAME.id,
    classificationForProduct(REVIEWED_TURN_ON_GAME, {
      isRomantic: true,
      isIntimate: true,
      expectedSources: CURATED_ONLY,
      basis:
        'Durex India official storefront describes a 60-card couples game with Fun, Flirty and Risqué intensity levels for exploring desires with a partner; adult couples product, restricted to exact age 21+ and Boyfriend, Girlfriend, Husband or Wife.',
      reviewedAt: '2026-12-11',
    }),
  ],
  [
    REVIEWED_LIGHTS_OFF_MASK.id,
    classificationForProduct(REVIEWED_LIGHTS_OFF_MASK, {
      isRomantic: true,
      isIntimate: true,
      expectedSources: CURATED_ONLY,
      basis:
        'Durex India official storefront positions this eye mask for partners exploring sensory play in the bedroom; adult couples product, restricted to exact age 21+ and Boyfriend, Girlfriend, Husband or Wife.',
      reviewedAt: '2026-12-11',
    }),
  ],
  [
    REVIEWED_POSITIONS_OF_PLAY.id,
    classificationForProduct(REVIEWED_POSITIONS_OF_PLAY, {
      isRomantic: true,
      isIntimate: true,
      expectedSources: CURATED_ONLY,
      basis:
        'Durex India official storefront states the 52-position card game is intended for adults aged 21 and over; adult couples product, restricted to exact age 21+ and Boyfriend, Girlfriend, Husband or Wife.',
      reviewedAt: '2026-12-11',
    }),
  ],
]);

/**
 * Returns the trusted entry for a product only if its identity matches exactly. Otherwise null.
 */
export function getTrustedGiftClassification(product) {
  const id = typeof product?.id === 'string' ? product.id : null;
  if (!id) return null;

  const entry = TRUSTED_GIFT_CLASSIFICATIONS.get(id);
  if (!entry) return null;

  if (product.merchant !== entry.merchant) return null;
  if (canonicalProductUrlKey(product.productUrl) !== entry.canonicalUrlKey) return null;
  // ?? keeps an explicit empty string untrusted: it is not treated as the curated default.
  if (!entry.expectedSources.includes(product.source ?? 'curated-catalogue')) return null;

  return entry;
}

export function isTrustedRomantic(product) {
  return getTrustedGiftClassification(product)?.isRomantic === true;
}

export function isTrustedIntimate(product) {
  return getTrustedGiftClassification(product)?.isIntimate === true;
}

/**
 * Fail-closed intimate status used by the matching engine.
 * - 'not-intimate':          no intimate classification is registered for this ID.
 * - 'trusted-intimate':      registered intimate product whose identity and source match exactly.
 * - 'untrusted-intimate-id': an intimate ID reused by a product whose identity does not match.
 *                            Such products are always rejected, so a forged copy cannot reach a
 *                            recipient the intimate rule would exclude.
 */
export function getIntimateClassificationStatus(product) {
  const id = typeof product?.id === 'string' ? product.id : null;
  const entry = id ? TRUSTED_GIFT_CLASSIFICATIONS.get(id) : null;
  if (!entry || entry.isIntimate !== true) return 'not-intimate';
  return getTrustedGiftClassification(product) ? 'trusted-intimate' : 'untrusted-intimate-id';
}