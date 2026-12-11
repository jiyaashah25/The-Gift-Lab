import { createHash } from 'node:crypto';
import { inferMerchantFromUrl, isValidMerchantUrl } from './productNormalizer.js';
import { evaluateRelevance, normalizeTitle } from './productRelevance.js';
import { enrichDiscoveredMetadata } from './productMetadataEnrichment.js';
import { PAGE_TOKEN_PATTERN, PRODUCT_ID_PATTERN } from './serpApiClient.js';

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
// Currency markers that make a price foreign, even when an INR marker also appears in the same label.
const FOREIGN_CURRENCY_PATTERN = /(\$|€|£|¥|₩|₽|₺|\b(?:USD|EUR|GBP|AED|SGD|CAD|AUD|NZD|JPY|CNY|CHF|SEK|NOK|DKK|TRY|MYR|THB|PHP|IDR|VND|ZAR|SAR|QAR|KWD|OMR|BHD|HKD|MXN|BRL|RM)\b)/i;
const INR_MARKER_PATTERN = /(₹|\bINR\b|\bRs\.?)/i;
const AMOUNT_PATTERN = /[0-9][0-9,]*(?:\.[0-9]+)?/g;

/**
 * Resolves an INR price from { extracted_price, price (label), currency }.
 * - A label is required whenever a numeric extracted price is used as evidence of currency.
 * - Foreign-currency markers reject the price even if an INR marker is also present.
 * - Ranges or several amounts in one label are ambiguous and rejected.
 * - A numeric extracted price must agree with the label amount.
 * - Without a label, only an explicit currency field of INR is accepted.
 * Returns { amount } or { rejected } with a reason. Never invents a price.
 */
export function resolveInrPrice({ extracted_price: extracted, price: label, currency } = {}) {
    const hasExtracted = typeof extracted === 'number' && Number.isFinite(extracted) && extracted > 0;
    const hasLabel = typeof label === 'string' && label.trim() !== '';

    if (hasLabel) {
        if (FOREIGN_CURRENCY_PATTERN.test(label)) return { rejected: 'price-foreign-currency' };
        if (!INR_MARKER_PATTERN.test(label)) return { rejected: 'price-missing-inr-marker' };
        const amounts = label.match(AMOUNT_PATTERN) || [];
        if (amounts.length !== 1) return { rejected: 'price-ambiguous-label' };
        const labelAmount = parseInrLabel(label);
        if (labelAmount === null) return { rejected: 'price-unparseable-label' };
        if (extracted !== undefined && extracted !== null && !hasExtracted) return { rejected: 'price-invalid-extracted' };
        if (hasExtracted && Math.abs(extracted - labelAmount) > 0.005) return { rejected: 'price-label-mismatch' };
        return { amount: labelAmount };
    }

    // No label: the only acceptable evidence is an explicit INR currency with a valid numeric price.
    if (currency === undefined || currency === null || currency === '') return { rejected: 'price-currency-unverified' };
    if (String(currency).trim().toUpperCase() !== 'INR') return { rejected: 'price-foreign-currency' };
    if (!hasExtracted) return { rejected: 'price-invalid-extracted' };
    return { amount: extracted };
}

/** Returns the INR amount, or null when the price is not reliably INR. */
export function parseInrPrice(item) {
    // Search results must carry a numeric extracted price; a label alone is not enough for a search result.
    if (typeof item?.extracted_price !== 'number') return null;
    const resolved = resolveInrPrice({
        extracted_price: item?.extracted_price,
        price: typeof item?.price === 'string' ? item.price : undefined,
        currency: item?.currency,
    });
    return resolved.amount ?? null;
}

/**
 * Judges a store offer's condition. The API documents the condition field as present only for second-hand offers,
 * so an absent or blank value is "not reported" and accepted. Explicitly new wording is accepted.
 * Any non-new wording is rejected. Any other value is unrecognised and rejected conservatively.
 */
const NON_NEW_CONDITION_PATTERN = /\b(used|pre[- ]?owned|preowned|second[- ]?hand|refurbished|renewed|reconditioned|open[- ]?box|like[- ]?new|certified|display model|damaged|ex[- ]?display|seller refurbished)\b/i;
const NEW_CONDITION_PATTERN = /^(new|brand new|new with box|new in box|new condition|new item)$/i;

export function evaluateOfferCondition(condition) {
    if (condition === undefined || condition === null) return { ok: true, status: 'not-reported' };
    if (typeof condition !== 'string') return { ok: false, reason: 'lookup-condition-unrecognised' };
    const text = condition.trim();
    if (!text) return { ok: true, status: 'not-reported' };
    if (NON_NEW_CONDITION_PATTERN.test(text)) return { ok: false, reason: 'lookup-second-hand-offer' };
    if (NEW_CONDITION_PATTERN.test(text)) return { ok: true, status: 'new' };
    return { ok: false, reason: 'lookup-condition-unrecognised' };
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
export function buildDiscoveredCandidate(item, entry, { allowLookup = true } = {}) {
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

    // Shopping results document product_link (a Google item page, never a merchant URL) and no merchant link field.
    // A direct approved link is accepted only if one is present; otherwise the result is a lookup candidate.
    const directLink = [item.link].find((candidate) => typeof candidate === 'string' && isValidMerchantUrl(candidate));
    if (!directLink) {
        const pageToken = typeof item.immersive_product_page_token === 'string'
            && PAGE_TOKEN_PATTERN.test(item.immersive_product_page_token)
            ? item.immersive_product_page_token
            : null;
        const lookupable = allowLookup && Boolean(pageToken || (sourceProductId && PRODUCT_ID_PATTERN.test(sourceProductId)));
        return {
            rejected: 'no-direct-merchant-link',
            lookupCandidate: lookupable,
            productId: sourceProductId,
            pageToken,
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
    const condition = evaluateOfferCondition(seller.condition);
    if (!condition.ok) return { rejected: condition.reason };
    if (!isValidMerchantUrl(seller.link)) return { rejected: 'lookup-no-approved-merchant-link' };
    const productUrl = canonicalizeMerchantUrl(seller.link);
    if (!productUrl) return { rejected: 'lookup-no-approved-merchant-link' };

    // Documented store fields: price / extracted_price (the offer price). Other currencies are rejected.
    const priceLabel = seller.price ?? seller.total_price;
    const priced = resolveInrPrice({
        extracted_price: seller.extracted_price,
        price: typeof priceLabel === 'string' ? priceLabel : undefined,
        currency: seller.currency,
    });
    if (priced.rejected) return { rejected: `lookup-${priced.rejected}` };
    const sellerPrice = priced.amount;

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