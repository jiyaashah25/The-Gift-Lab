/**
 * Owner-controlled sharing for saved gift lists.
 *
 * A saved search is private by default. Its owner must create a share, which stays public
 * for SHARE_TTL_MS and then expires. Expired or never-shared searches are not visible to anyone
 * except the owner, through the normal authenticated routes.
 */

export const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/** Fields written onto a saved search when the owner shares it. */
export function buildShareFields(now = Date.now()) {
    return { sharedUntil: new Date(now + SHARE_TTL_MS).toISOString() };
}

/** Fields written when the owner stops sharing. */
export function buildUnshareFields() {
    return { sharedUntil: null };
}

/** True only when the search has an unexpired share. Missing, null or past timestamps are not shared. */
export function isShareActive(data, now = Date.now()) {
    if (!data || typeof data.sharedUntil !== 'string') return false;
    const until = Date.parse(data.sharedUntil);
    return Number.isFinite(until) && until > now;
}