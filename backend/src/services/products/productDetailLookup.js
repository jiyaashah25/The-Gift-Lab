import { buildRecordFromSellerOffer } from './productDiscoveryRecords.js';

export const MAX_SELLERS_CONSIDERED = 10;

/** Extracts the seller list from a google_product response, tolerating both documented shapes. */
export function extractSellers(json) {
    const sellers = json?.sellers_results?.online_sellers ?? json?.product_results?.sellers_results?.online_sellers;
    return Array.isArray(sellers) ? sellers : [];
}

/**
 * Chooses the first seller offer that yields an approved direct merchant link and an explicit INR price.
 * Google-hosted seller links are rejected by the merchant rules; no redirect is ever followed.
 */
export function selectApprovedOffer(sellers, { title, productId, entry }) {
    const reasons = {};
    for (const seller of sellers.slice(0, MAX_SELLERS_CONSIDERED)) {
        const outcome = buildRecordFromSellerOffer(seller, { title, productId, entry });
        if (outcome.record) return outcome;
        reasons[outcome.rejected] = (reasons[outcome.rejected] || 0) + 1;
    }
    const detail = Object.keys(reasons).length ? 'no-approved-offer' : 'lookup-no-sellers';
    return { rejected: detail, sellerReasons: reasons };
}