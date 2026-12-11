import { env } from '../../config/env.js';
import { resolveInrPrice } from './productDiscoveryRecords.js';
import { classifyProviderError } from './serpApiClient.js';

export const SERPER_ENDPOINT = 'https://google.serper.dev/shopping';
const REQUEST_TIMEOUT_MS = 10000;

export class SerperError extends Error {
    constructor(kind, message, { status = null, retryable = false } = {}) {
        super(message);
        this.name = 'SerperError';
        this.provider = 'serper';
        this.kind = kind; // 'auth' | 'rate_limited' | 'quota_exhausted' | 'http' | 'timeout' | 'network' | 'bad_response' | 'api_error'
        this.status = status;
        this.retryable = retryable;
    }
}

function scrubSerperKey(text, apiKey) {
    const value = String(text ?? '');
    if (!apiKey) return value;
    return value.split(apiKey).join('[REDACTED]');
}

/**
 * Serper Google Shopping for India in English. The key is sent only in the X-API-KEY header:
 * it is never placed in the URL, the body, a thrown message, or a log line.
 */
export async function searchSerperShopping(query, {
    apiKey = env.serper.apiKey,
    fetchImpl = fetch,
    timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
    if (!apiKey) {
        throw new SerperError('auth', 'SERPER_API_KEY is not configured.', { retryable: false });
    }

    let response;
    try {
        response = await fetchImpl(SERPER_ENDPOINT, {
            method: 'POST',
            headers: {
                'X-API-KEY': apiKey,
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
            body: JSON.stringify({ q: query, gl: 'in', hl: 'en' }),
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (err) {
        const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
        throw new SerperError(
            timedOut ? 'timeout' : 'network',
            timedOut ? 'Serper request timed out.' : 'Serper network error.',
            { retryable: false }
        );
    }

    if (response.status === 401 || response.status === 403) {
        throw new SerperError('auth', `Serper rejected the API key (HTTP ${response.status}).`, { status: response.status });
    }
    if (response.status === 429) {
        throw new SerperError('rate_limited', 'Serper rate limit reached.', { status: 429, retryable: true });
    }
    if (!response.ok) {
        throw new SerperError('http', `Serper responded with HTTP ${response.status}.`, { status: response.status });
    }

    let json;
    try {
        if (typeof response.text === 'function') {
            // Quote large integer productId values before parsing: JSON numbers above 2^53 lose digits otherwise.
            const raw = await response.text();
            json = JSON.parse(raw.replace(/("productId"\s*:\s*)(\d{1,30})(?=\s*[,}])/g, '$1"$2"'));
        } else {
            json = await response.json();
        }
    } catch {
        throw new SerperError('bad_response', 'Serper returned a non-JSON response.');
    }

    const providerMessage = typeof json?.message === 'string' ? json.message : (typeof json?.error === 'string' ? json.error : '');
    if (providerMessage) {
        const kind = classifyProviderError(providerMessage);
        throw new SerperError(kind, scrubSerperKey(`Serper error: ${providerMessage}`, apiKey));
    }
    // A missing shopping key means no results; any other non-array value is a malformed response.
    if (!json || typeof json !== 'object' || (json.shopping !== undefined && !Array.isArray(json.shopping))) {
        throw new SerperError('bad_response', 'Serper returned an unexpected response shape.');
    }
    return json;
}

/** Accepts a product ID string, or a number that is still exact. An inexact number is dropped, never rounded. */
function normalizeProductId(value) {
    if (typeof value === 'string' && /^[0-9]{1,30}$/.test(value)) return value;
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
    return undefined;
}

/**
 * Maps one Serper shopping item onto the shape the shared candidate builder already understands.
 * Price: only an explicit INR label yields an amount. Anything else leaves extracted_price undefined,
 * which the shared builder rejects. No value is invented.
 */
export function normalizeSerperShoppingItem(item) {
    if (!item || typeof item !== 'object') return null;
    const label = typeof item.price === 'string' ? item.price : undefined;
    const priced = resolveInrPrice({ price: label });
    return {
        title: item.title,
        link: typeof item.link === 'string' ? item.link : undefined,
        product_id: normalizeProductId(item.productId),
        price: label,
        extracted_price: priced.amount,
        thumbnail: typeof item.imageUrl === 'string' ? item.imageUrl : undefined,
        rating: typeof item.rating === 'number' ? item.rating : undefined,
        reviews: Number.isInteger(item.ratingCount) && item.ratingCount >= 0 ? item.ratingCount : undefined,
        source: item.source,
        position: item.position,
    };
}