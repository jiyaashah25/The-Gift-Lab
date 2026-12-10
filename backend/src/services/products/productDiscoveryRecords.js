import { createHash } from 'node:crypto';
import { inferMerchantFromUrl, isValidMerchantUrl } from './productNormalizer.js';
import { evaluateRelevance, normalizeTitle } from './productRelevance.js';
import { enrichDiscoveredMetadata } from './productMetadataEnrichment.js';

export const DISCOVERED_SOURCE = 'serpapi-google-shopping';

// Query parameters that carry tracking or affiliate data. Never stored, never used for identity.
const TRACKING_PARAM_PATTERN = /^(utm_[a-z]+|ref|ref_|tag|linkcode|linkid|fbclid|gclid|msclkid|affid|affiliate|aff|psc|th|smid|sr|spm|source)$/i;
// Parameters that are part of a product identity on a given host. Everything else is dropped.
const IDENTITY_PARAMS_BY_HOST = Object.freeze({
    'flipkart.com': ['pid', 'lid'],
    'www.flipkart.com': ['pid', 'lid'],
});

/**
 * Canonical merchant product URL: https, lowercase host, no fragment, no tracking or affiliate
 * parameters, no trailing slash. Returns null for anything that is not a valid HTTPS URL.
 */
export function canonicalizeMerchantUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    let url;
    try {
        url = new URL(rawUrl.trim());
    } catch {
        return null;
    }
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    const allowedParams = IDENTITY_PARAMS_BY_HOST[host] || [];
    const kept = new URLSearchParams();
    for (const [key, value] of url.searchParams) {
        const lower = key.toLowerCase();
        if (TRACKING_PARAM_PATTERN.test(lower)) continue;
        if (allowedParams.includes(lower)) kept.set(lower, value);
    }
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const query = kept.toString();
    return `https://${host}${path}${query ? `?${[...kept.keys()].sort().map((k) => `${k}=${kept.get(k)}`).join('&')}` : ''}`;
}

/** Identity key used for dedupe: host plus path, with query and tracking removed. */
export function canonicalProductUrl(rawUrl) {
    const canonical = canonicalizeMerchantUrl(rawUrl);
    if (!canonical) return '';
    const url = new URL(canonical);
    return `${url.hostname}${url.pathname.replace(/\/+$/, '')}`;
}

/** Stable ID from reliable source identifiers, merchant and canonical product URL. */
export function buildDiscoveredProductId({ sourceProductId, merchant, productUrl }) {
    const material = [sourceProductId || '', merchant || '', canonicalProductUrl(productUrl)].join('|');
    const digest = createHash('sha256').update(material).digest('hex').slice(0, 24);
    return `serpapi-${digest}`;
}

/** Parses an INR price. Only a positive finite number with an explicit INR marker is accepted. */
export function parseInrPrice(item) {
    const amount = item?.extracted_price;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
    const label = typeof item?.price === 'string' ? item.price : '';
    if (label && !/(₹|\bINR\b|\bRs\.?)/i.test(label)) return null;
    if (!label && item?.currency && String(item.currency).toUpperCase() !== 'INR') return null;
    if (!label && !item?.currency) return null;
    return amount;
}

/**
 * Parses an INR amount from a seller price label such as "₹6,499" or "Rs. 6,499.00".
 * The label must carry an explicit INR marker; other currencies and bare numbers are rejected.
 */
export function parseInrLabel(label) {
    if (typeof label !== 'string') return null;
    const match = label.match(/(?:₹|\bINR\b|\bRs\.?)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i);
    if (!match) return null;
    const amount = Number(match[1].replace(/,/g, ''));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function optionalHttpsUrl(value) {
    return canonicalizeMerchantUrl(value);
}

/**
 * A usable image must be an HTTPS URL on an approved merchant host. Google-hosted thumbnails
 * are not reused. When no suitable image exists the existing placeholder fallback applies.
 */
function usableImageUrl(value) {
    const canonical = optionalHttpsUrl(value);
    if (!canonical) return null;
    return inferMerchantFromUrl(canonical) === 'Curated' ? null : canonical;
}

function buildRecord({ title, productUrl, merchant, price, sourceProductId, imageUrl, rating, reviewCount, entry, description = '' }) {
    const metadata = enrichDiscoveredMetadata({ title, description });
    const id = buildDiscoveredProductId({ sourceProductId, merchant, productUrl });
    return {
        id,
        title,
        description,
        category: entry.category,
        interests: [entry.category],
        genderTags: metadata.genderTags,
        personalityTags: [],
        occasionTags: metadata.occasionTags,
        relationshipTags: metadata.relationshipTags,
        giftingIntentTags: metadata.giftingIntentTags,
        price,
        currency: 'INR',
        priceStatus: 'indicative',
        productUrl,
        merchant,
        imageUrl,
        imageType: imageUrl ? 'marketplace' : 'placeholder',
        availability: 'check_merchant',
        minAge: null,
        rating,
        reviewCount,
        sourceProductId,
        source: DISCOVERED_SOURCE,
        isDiscovered: true,
        searchQuery: entry.query,
        lastVerifiedAt: null,
    };
}

/**
 * Converts one Google Shopping result into a candidate record, or a rejection.
 * Returns { record } when a direct approved merchant link exists,
 * { rejected, lookupCandidate: true } when the result is relevant but needs a product-detail lookup,
 * or { rejected } with a clear reason otherwise.
 */
export function buildDiscoveredCandidate(item, entry) {
    if (!item || typeof item !== 'object') return { rejected: 'malformed-result' };

    const title = normalizeTitle(item.title);
    if (!title) return { rejected: 'missing-title' };
    if (item.second_hand_condition) return { rejected: 'second-hand-or-blocked' };

    const relevance = evaluateRelevance(title, entry);
    if (!relevance.relevant) return { rejected: relevance.reason };

    const sourceProductId = typeof item.product_id === 'string' || typeof item.product_id === 'number'
        ? String(item.product_id)
        : null;
    const rating = typeof item.rating === 'number' && item.rating >= 0 && item.rating <= 5 ? item.rating : null;
    const reviewCount = Number.isInteger(item.reviews) && item.reviews >= 0 ? item.reviews : null;

    const directLink = [item.link].find((candidate) => typeof candidate === 'string' && isValidMerchantUrl(candidate));
    if (!directLink) {
        // Google-hosted links are never stored. A lookup may resolve a real merchant offer later.
        return {
            rejected: 'no-direct-merchant-link',
            lookupCandidate: Boolean(sourceProductId),
            productId: sourceProductId,
            title,
            entry,
        };
    }

    const productUrl = canonicalizeMerchantUrl(directLink);
    if (!productUrl) return { rejected: 'no-direct-merchant-link' };

    const price = parseInrPrice(item);
    if (price === null) return { rejected: 'invalid-or-unverified-inr-price' };

    const merchant = inferMerchantFromUrl(productUrl);
    if (merchant === 'Curated') return { rejected: 'unsupported-merchant' };

    return {
        record: buildRecord({
            title,
            productUrl,
            merchant,
            price,
            sourceProductId,
            imageUrl: usableImageUrl(item.thumbnail),
            rating,
            reviewCount,
            entry,
        }),
    };
}

/**
 * Builds a record from a product-detail lookup seller offer. The seller link must be a direct
 * approved merchant URL and the price must be an explicit INR value. Returns { record } or { rejected }.
 */
export function buildRecordFromSellerOffer(seller, { title, productId, entry, rating = null, reviewCount = null }) {
    if (!seller || typeof seller !== 'object') return { rejected: 'lookup-malformed-offer' };
    if (!isValidMerchantUrl(seller.link)) return { rejected: 'lookup-no-approved-merchant-link' };
    const productUrl = canonicalizeMerchantUrl(seller.link);
    if (!productUrl) return { rejected: 'lookup-no-approved-merchant-link' };

    const priceLabel = seller.total_price ?? seller.price ?? seller.base_price;
    const sellerPrice = parseInrPrice({
        extracted_price: seller.extracted_price ?? parseInrLabel(priceLabel),
        price: priceLabel,
    });
    if (sellerPrice === null) return { rejected: 'lookup-invalid-or-unverified-inr-price' };

    const merchant = inferMerchantFromUrl(productUrl);
    if (merchant === 'Curated') return { rejected: 'unsupported-merchant' };

    return {
        record: buildRecord({
            title,
            productUrl,
            merchant,
            price: sellerPrice,
            sourceProductId: productId,
            imageUrl: null,
            rating,
            reviewCount,
            entry,
        }),
    };
}

export { evaluateRelevance };