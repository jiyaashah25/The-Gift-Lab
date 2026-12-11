import { env } from '../config/env.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { secretsMatch } from '../utils/secretCompare.js';
import { getSyncStatus, runProductDiscoverySync } from '../services/products/productSyncService.js';

function requireSyncSecret(req) {
    if (!env.productSyncSecret) {
        throw new AppError(503, 'PRODUCT_SYNC_NOT_CONFIGURED', 'PRODUCT_SYNC_SECRET is not configured on the server.');
    }
    if (!secretsMatch(req.headers['x-product-sync-secret'], env.productSyncSecret)) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid or missing product sync secret.');
    }
}

export async function runProductSync(req, res) {
    requireSyncSecret(req);
    const summary = await runProductDiscoverySync({
        trigger: req.headers['x-sync-trigger'] === 'scheduled' ? 'scheduled' : 'manual',
    });

    if (summary.status === 'busy') {
        throw new AppError(409, 'SYNC_ALREADY_RUNNING', 'A product sync is already running. Try again later.');
    }
    if (summary.status === 'quota-exhausted') {
        throw new AppError(429, 'SERPAPI_DAILY_LIMIT_REACHED', 'The daily SerpApi search limit has been reached.', summary.quota);
    }
    // Not configured is a failure of the scheduled job, not a success: return a non-2xx status.
    if (summary.status === 'skipped') {
        throw new AppError(503, 'SERPAPI_NOT_CONFIGURED', 'Product sync skipped: SERPAPI_API_KEY is not configured.');
    }
    // Failed runs and runs that could not save products are non-2xx so schedulers report them.
    if (summary.status === 'failed' || summary.persistenceFailures > 0) {
        return sendSuccess(res, summary, 502);
    }
    // 'partial' (some searches or lookups failed) stays 200 with the status in the body; the workflow flags it.
    return sendSuccess(res, summary, 200);
}

export async function getProductSyncStatus(req, res) {
    requireSyncSecret(req);
    return sendSuccess(res, await getSyncStatus());
}