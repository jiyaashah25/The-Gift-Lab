import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { getSyncStatus, runProductDiscoverySync } from '../services/products/productSyncService.js';

function secretMatches(provided) {
    const expected = env.productSyncSecret;
    if (!expected || typeof provided !== 'string') return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
}

function requireSyncSecret(req) {
    if (!env.productSyncSecret) {
        throw new AppError(503, 'PRODUCT_SYNC_NOT_CONFIGURED', 'PRODUCT_SYNC_SECRET is not configured on the server.');
    }
    if (!secretMatches(req.headers['x-product-sync-secret'])) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid or missing product sync secret.');
    }
}

export async function runProductSync(req, res) {
    requireSyncSecret(req);
    const summary = await runProductDiscoverySync({ trigger: req.headers['x-sync-trigger'] === 'scheduled' ? 'scheduled' : 'manual' });

    if (summary.status === 'busy') {
        throw new AppError(409, 'SYNC_ALREADY_RUNNING', 'A product sync is already running. Try again later.');
    }
    if (summary.status === 'quota-exhausted') {
        throw new AppError(429, 'SERPAPI_DAILY_LIMIT_REACHED', 'The daily SerpApi search limit has been reached.', summary.quota);
    }
    return sendSuccess(res, summary, summary.status === 'failed' ? 502 : 200);
}

export async function getProductSyncStatus(req, res) {
    requireSyncSecret(req);
    return sendSuccess(res, await getSyncStatus());
}