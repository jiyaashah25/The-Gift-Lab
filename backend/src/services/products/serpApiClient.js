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

const AUTH_ERROR_PATTERN = /\b(api[ _-]?key|unauthori[sz]ed|invalid key|authentication|forbidden)\b/i;
// Only explicit quota phrasing counts. Generic words such as "out of stock" or "exceeded expectations" do not.
const QUOTA_ERROR_PATTERN = /\b(?:runs? out of (?:searches?|credits?)|out of (?:searches|credits)|credits? (?:are |is )?exhausted|(?:daily |monthly )?(?:search )?limit (?:has been |have been )?(?:reached|exceeded)|rate limit (?:exceeded|reached))\b/i;

/**
 * Classifies a provider error message. Authentication problems are never treated as quota exhaustion,
 * because they must not trigger a fallback provider.
 */
export function classifyProviderError(message) {
    const text = String(message || '');
    if (AUTH_ERROR_PATTERN.test(text)) return 'auth';
    if (QUOTA_ERROR_PATTERN.test(text)) return 'quota_exhausted';
    return 'api_error';
}

/** True only for a genuine quota or rate-limit response, which is the sole trigger for the Serper fallback. */
export function isProviderQuotaError(err) {
    return Boolean(err) && (err.kind === 'rate_limited' || err.kind === 'quota_exhausted');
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
    if (response.status === 401 || response.status === 403) {
        throw new SerpApiError('auth', `SerpApi rejected the API key (HTTP ${response.status}).`, {
            status: response.status,
            retryable: false,
        });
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
        const kind = classifyProviderError(json.error);
        throw new SerpApiError(kind, scrubSecrets(`SerpApi error: ${json.error}`, apiKey), {
            retryable: false,
        });
    }

    return json;
}