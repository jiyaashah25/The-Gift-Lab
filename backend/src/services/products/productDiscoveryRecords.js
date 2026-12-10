import { createHash } from 'node:crypto';
import { inferMerchantFromUrl, isValidMerchantUrl } from './productNormalizer.js';

export const DISCOVERED_SOURCE = 'serpapi-google-shopping';
const BLOCKED_TITLE_PATTERN = /\b(used|refurbished|pre-?owned|second[- ]hand|replica|fake)\b/i;

/** Stable ID from reliable source identifiers, merchant and product URL. */
export function buildDiscoveredProductId({ sourceProductId, merchant, productUrl }) {
    const canonicalUrl = canonicalProductUrl(productUrl);
    const material = [sourceProductId || '', merchant || '', canonicalUrl].join('|');
    const digest = createHash('sha256').update(material).digest('hex').slice(0, 24);
    return `serpapi-${digest}`;
}

export function canonicalProductUrl(rawUrl) {
    try {
        const url = new URL(String(rawUrl).trim());
        return `${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
    } catch {
        return '';
    }
}

/** Parses an INR price. Only a positive finite number with an explicit INR marker is accepted. */
export function parseInrPrice(item) {
    const amount = item?.extracted_price;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
    const label = typeof item?.price === 'string' ? item.price : '';
    if (label && !/(₹|\bINR\b|\bRs\.?)/i.test(label)) return null; // foreign currency: reject
    if (!label && item?.currency && String(item.currency).toUpperCase() !== 'INR') return null;
    if (!label && !item?.currency) return null; // currency unverified: reject
    return amount;
}

function pickMerchantUrl(item) {
    for (const candidate of [item?.link, item?.product_link]) {
        if (typeof candidate === 'string' && isValidMerchantUrl(candidate)) {
            return candidate.trim();
        }
    }
    return null;
}

function optionalHttpsUrl(value) {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' ? url.toString() : null;
    } catch {
        return null;
    }
}

/**
 * Converts one SerpApi shopping result into a candidate record, or a rejection reason.
 * Never fabricates a link, price, rating or image: missing fields stay null.
 */
export function buildDiscoveredCandidate(item, queryEntry) {
    if (!item || typeof item !== 'object') return { rejected: 'malformed-result' };

    const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
    if (!title) return { rejected: 'missing-title' };
    if (BLOCKED_TITLE_PATTERN.test(title) || item.second_hand_condition) {
        return { rejected: 'second-hand-or-blocked' };
    }

    const relevant = queryEntry.requiredTerms.some((term) =>
        new RegExp(`(^|[^a-z])${term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(title)
    );
    if (!relevant) return { rejected: 'irrelevant-to-query' };

    const productUrl = pickMerchantUrl(item);
    if (!productUrl) return { rejected: 'no-direct-merchant-link' };

    const price = parseInrPrice(item);
    if (price === null) return { rejected: 'invalid-or-unverified-inr-price' };

    const merchant = inferMerchantFromUrl(productUrl);
    if (merchant === 'Curated') return { rejected: 'unsupported-merchant' };

    const sourceProductId = typeof item.product_id === 'string' || typeof item.product_id === 'number'
        ? String(item.product_id)
        : null;
    const id = buildDiscoveredProductId({ sourceProductId, merchant, productUrl });

    const rating = typeof item.rating === 'number' && item.rating >= 0 && item.rating <= 5 ? item.rating : null;
    const reviewCount = Number.isInteger(item.reviews) && item.reviews >= 0 ? item.reviews : null;
    const imageUrl = optionalHttpsUrl(item.thumbnail);

    return {
        record: {
            id,
            title,
            description: '',
            category: queryEntry.category,
            interests: [queryEntry.category],
            genderTags: [],
            personalityTags: [],
            occasionTags: [],
            relationshipTags: [],
            giftingIntentTags: [],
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
            searchQuery: queryEntry.query,
            lastVerifiedAt: null,
        },
    };
}