import { buildRecordFromSellerOffer } from './productDiscoveryRecords.js';

export const MAX_STORES_CONSIDERED = 10;

/** Extracts the store offers from a Google Product response (documented path: product_results.stores). */
export function extractStores(json) {
    const stores = json?.product_results?.stores;
    return Array.isArray(stores) ? stores : [];
}

/** Backwards-compatible name for the store list. */
export const extractSellers = extractStores;

/**
 * Chooses the first seller offer that yields an approved direct merchant link and an explicit INR price.
 * Google-hosted seller links are rejected by the merchant rules; no redirect is ever followed.
 */
export function selectApprovedOffer(stores, { title, productId, entry }) {
    const reasons = {};
    const candidates = stores.slice(0, MAX_STORES_CONSIDERED);
    let inspected = 0;
    for (const store of candidates) {
        inspected += 1;
        const outcome = buildRecordFromSellerOffer(store, { title, productId, entry });
        if (outcome.record) return { ...outcome, sellerReasons: reasons, storesConsidered: inspected };
        reasons[outcome.rejected] = (reasons[outcome.rejected] || 0) + 1;
    }
    const detail = Object.keys(reasons).length ? 'no-approved-offer' : 'lookup-no-stores';
    return { rejected: detail, sellerReasons: reasons, storesConsidered: inspected };
}