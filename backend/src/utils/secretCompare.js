import { timingSafeEqual } from 'node:crypto';

/**
 * Constant-time comparison of a provided secret against the configured one.
 * Returns false when either value is missing or the lengths differ.
 */
export function secretsMatch(provided, expected) {
    if (typeof provided !== 'string' || typeof expected !== 'string') return false;
    if (!expected) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
}