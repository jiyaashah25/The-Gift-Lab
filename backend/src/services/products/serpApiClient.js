import { env } from '../../config/env.js';

export const SERPAPI_ENDPOINT = 'https://serpapi.com/search.json';
const REQUEST_TIMEOUT_MS = 10000;

export class SerpApiError extends Error {
    constructor(kind, message, { status = null, retryable = false } = {}) {
        super(message);
        this.name = 'SerpApiError';
        this.kind = kind; // 'timeout' | 'rate_limited' | 'http' | 'network' | 'bad_response' | 'api_error'
        this.status = status;
        this.retryable = retryable;
    }
}

/** Removes any occurrence of the API key from text before it can reach logs or responses. */
export function scrubSecrets(text, apiKey = env.serpApi.apiKey) {
    const value = String(text ?? '');
    if (!apiKey) return value;
    return value.split(apiKey).join('[REDACTED]');
}

/**
 * Calls SerpApi's Google Shopping engine for India, in English, priced in INR.
 * Only an authorised API key from SERPAPI_API_KEY is used; the key is never returned or logged.
 */
export async function searchGoogleShopping(query, options = {}) {
    return callSerpApi({
        engine: 'google_shopping',
        q: query,
        google_domain: 'google.co.in',
        gl: 'in',
        hl: 'en',
        currency: 'INR',
    }, options);
}

/**
 * Documented product-detail lookup. Returns the seller list for one Google product ID.
 * Seller links are untrusted until a caller validates them against the approved merchant rules.
 */
export const PAGE_TOKEN_PATTERN = /^[A-Za-z0-9_\-=]{20,4000}$/;
export const PRODUCT_ID_PATTERN = /^[0-9]{6,30}$/;

/**
 * Documented Google Product lookup. Accepts { pageToken } (preferred: the immersive_product_page_token of a
 * shopping result) or { productId }. A bare string is treated as a product ID for backwards compatibility.
 */
export async function searchGoogleProductOffers(target, options = {}) {
    const params = typeof target === 'string' ? { productId: target } : (target || {});
    const identifier = {};
    if (params.pageToken !== undefined) {
        if (typeof params.pageToken !== 'string' || !PAGE_TOKEN_PATTERN.test(params.pageToken)) {
            throw new SerpApiError('bad_request', 'Invalid Google page token.', { retryable: false });
        }
        identifier.page_token = params.pageToken;
    } else if (typeof params.productId === 'string' && PRODUCT_ID_PATTERN.test(params.productId)) {
        identifier.product_id = params.productId;
    } else {
        throw new SerpApiError('bad_request', 'A valid Google page token or product ID is required.', { retryable: false });
    }
    return callSerpApi({
        engine: 'google_product',
        ...identifier,
        google_domain: 'google.co.in',
        gl: 'in',
        hl: 'en',
        currency: 'INR',
    }, options);
}

async function callSerpApi(fixedParams, {
    apiKey = env.serpApi.apiKey,
    fetchImpl = fetch,
    timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
    if (!apiKey) {
        throw new SerpApiError('http', 'SERPAPI_API_KEY is not configured.', { retryable: false });
    }

    const params = new URLSearchParams({ ...fixedParams, api_key: apiKey });

    let response;
    try {
        response = await fetchImpl(`${SERPAPI_ENDPOINT}?${params.toString()}`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (err) {
        const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
        throw new SerpApiError(
            timedOut ? 'timeout' : 'network',
            scrubSecrets(timedOut ? 'SerpApi request timed out.' : `SerpApi network error: ${err?.message}`, apiKey),
            { retryable: true }
        );
    }

    if (response.status === 429) {
        throw new SerpApiError('rate_limited', 'SerpApi rate limit reached.', { status: 429, retryable: true });
    }
    if (!response.ok) {
        const retryable = response.status >= 500;
        throw new SerpApiError('http', `SerpApi responded with HTTP ${response.status}.`, {
            status: response.status,
            retryable,
        });
    }

    let json;
    try {
        json = await response.json();
    } catch {
        throw new SerpApiError('bad_response', 'SerpApi returned a non-JSON response.', { retryable: false });
    }

    if (json && typeof json.error === 'string' && json.error) {
        throw new SerpApiError('api_error', scrubSecrets(`SerpApi error: ${json.error}`, apiKey), {
            retryable: false,
        });
    }

    return json;
}