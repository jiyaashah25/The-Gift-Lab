#!/usr/bin/env node
/**
 * Triggers the backend product discovery sync from GitHub Actions and reports the outcome honestly.
 *
 * Used by .github/workflows/product-sync-cron.yml. Runs on the runner's preinstalled Node.js (>= 18),
 * no dependencies. Unit/integration tests: backend/tests/productSyncWorkflow.test.js.
 *
 * Inputs (environment only, never argv or URLs):
 *   BACKEND_API_URL      required  Backend base URL, with or without a trailing "/api".
 *   PRODUCT_SYNC_SECRET  required  Sent only in the x-product-sync-secret header.
 *   GITHUB_EVENT_NAME    optional  "schedule" => x-sync-trigger: scheduled, anything else => manual.
 *   GITHUB_STEP_SUMMARY  optional  File the run summary is appended to.
 *
 * Outcome => exit code (see OUTCOMES): completed/partial/busy exit 0, everything else exits 1.
 * A quota-exhausted run (HTTP 429 SERPAPI_DAILY_LIMIT_REACHED) is NOT a successful sync, so it exits 1.
 * A successful Serper fallback is reported by the backend as HTTP 200 "completed" and stays a success.
 *
 * Retry policy (the sync endpoint spends provider quota, so retries are deliberately narrow):
 *   - Warm-up GET /api/health is idempotent and retried a few times (Render free tier cold starts).
 *   - The sync POST is retried only when the request provably did not reach the application:
 *     connection refused / DNS failure / connect timeout, or a 502/503 that is not the app's JSON envelope.
 *   - Never retried: timeouts (the sync may still be running), HTTP 429, 401/403, 409, 5xx from the app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULTS = Object.freeze({
    warmupAttempts: 4,
    warmupTimeoutMs: 60_000,
    warmupDelayMs: 10_000,
    requestTimeoutMs: 180_000,
    // One entry per allowed retry: [30s, 60s] => at most 3 POST attempts in total.
    retryDelaysMs: Object.freeze([30_000, 60_000]),
    // The whole script (warm-up + attempts + delays) stops starting new work after this budget.
    // The workflow job timeout is larger, so this script always gets to print a clear final message.
    timeBudgetMs: 600_000,
});

const MIN_ATTEMPT_MS = 30_000;
const MAX_BODY_CHARS = 1_000_000;

/** outcome => exit code and presentation. Change an exitCode here to change how the job is reported. */
export const OUTCOMES = Object.freeze({
    completed: { exitCode: 0, level: 'notice', label: 'COMPLETED' },
    partial: { exitCode: 0, level: 'warning', label: 'PARTIAL (some searches, lookups or saves failed)' },
    busy: { exitCode: 0, level: 'warning', label: 'SKIPPED (another sync is already running)' },
    quota_exhausted: { exitCode: 1, level: 'error', label: 'NOT SYNCED (daily provider quota exhausted)' },
    rate_limited: { exitCode: 1, level: 'error', label: 'FAILED (HTTP rate limit, not the provider quota)' },
    auth_failed: { exitCode: 1, level: 'error', label: 'FAILED (authentication rejected)' },
    not_configured: { exitCode: 1, level: 'error', label: 'FAILED (backend not configured for product sync)' },
    backend_failed: { exitCode: 1, level: 'error', label: 'FAILED (backend or gateway error)' },
    unexpected_response: { exitCode: 1, level: 'error', label: 'FAILED (unexpected response)' },
    network_error: { exitCode: 1, level: 'error', label: 'FAILED (could not reach the backend)' },
    timeout: { exitCode: 1, level: 'error', label: 'FAILED (no response in time; sync may still be running)' },
    budget_exhausted: { exitCode: 1, level: 'error', label: 'FAILED (script time budget exhausted)' },
    config_error: { exitCode: 1, level: 'error', label: 'FAILED (workflow configuration problem)' },
});

const SAFE_NETWORK_CODES = new Set([
    'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT',
]);
const COUNTER_KEYS = [
    'searchesAttempted', 'searchesSucceeded', 'productsDiscovered', 'accepted', 'created', 'updated',
    'unchanged', 'skipped', 'persistenceFailures', 'lookupsAttempted', 'lookupsResolved',
];

// ---------------------------------------------------------------------------------------------
// Log safety helpers
// ---------------------------------------------------------------------------------------------

/** Single-line, length-bounded text. Control characters (including newlines) become spaces. */
export function sanitizeText(value, max = 300) {
    const text = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Replaces every occurrence of each secret with *** (defence in depth on top of GitHub's own masking). */
export function redact(text, secrets) {
    let out = String(text);
    for (const secret of secrets) {
        if (typeof secret === 'string' && secret.length >= 4) out = out.split(secret).join('***');
    }
    return out;
}

const escapeCommandData = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escapeCommandProperty = (s) => escapeCommandData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

// ---------------------------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------------------------

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Validates BACKEND_API_URL without ever echoing it. Rejects plain http (except loopback, for tests),
 * embedded credentials, and query strings/fragments (a secret must never travel in a URL).
 */
export function resolveBackendBase(raw) {
    let url;
    try {
        url = new URL(String(raw ?? '').trim());
    } catch {
        return { ok: false, reason: 'BACKEND_API_URL is not a valid absolute URL.' };
    }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname))) {
        return { ok: false, reason: 'BACKEND_API_URL must use https:// (the sync secret is sent in a request header).' };
    }
    if (url.username || url.password) {
        return { ok: false, reason: 'BACKEND_API_URL must not contain embedded credentials.' };
    }
    if (url.search || url.hash) {
        return { ok: false, reason: 'BACKEND_API_URL must not contain a query string or fragment.' };
    }
    let basePath = url.pathname.replace(/\/+$/, '');
    if (basePath.endsWith('/api')) basePath = basePath.slice(0, -'/api'.length);
    return { ok: true, base: `${url.origin}${basePath}`, host: url.host };
}

function intFromEnv(env, key, fallback, min, max) {
    const raw = env[key];
    if (raw === undefined || raw === '') return fallback;
    const n = Number(raw);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/**
 * Optional PRODUCT_SYNC_* overrides. They exist so tests can run in milliseconds; the workflow sets none
 * of them. Every value is clamped so a bad override cannot create an unbounded or infinite retry loop.
 */
export function parseTuning(env = {}) {
    const delaysRaw = env.PRODUCT_SYNC_RETRY_DELAYS_MS;
    let retryDelaysMs = DEFAULTS.retryDelaysMs;
    if (typeof delaysRaw === 'string' && delaysRaw.trim() !== '') {
        const parsed = delaysRaw.split(',').map((s) => Number(s.trim()));
        if (parsed.length <= 5 && parsed.every((n) => Number.isInteger(n) && n >= 0 && n <= 300_000)) retryDelaysMs = parsed;
    }
    return {
        warmupAttempts: intFromEnv(env, 'PRODUCT_SYNC_WARMUP_ATTEMPTS', DEFAULTS.warmupAttempts, 1, 6),
        warmupTimeoutMs: intFromEnv(env, 'PRODUCT_SYNC_WARMUP_TIMEOUT_MS', DEFAULTS.warmupTimeoutMs, 50, 120_000),
        warmupDelayMs: intFromEnv(env, 'PRODUCT_SYNC_WARMUP_DELAY_MS', DEFAULTS.warmupDelayMs, 0, 60_000),
        requestTimeoutMs: intFromEnv(env, 'PRODUCT_SYNC_REQUEST_TIMEOUT_MS', DEFAULTS.requestTimeoutMs, 50, 300_000),
        retryDelaysMs,
        timeBudgetMs: intFromEnv(env, 'PRODUCT_SYNC_TIME_BUDGET_MS', DEFAULTS.timeBudgetMs, 1_000, 840_000),
    };
}

// ---------------------------------------------------------------------------------------------
// Response classification (pure)
// ---------------------------------------------------------------------------------------------

/** Returns the parsed body only when it has the backend's { success: boolean, ... } envelope. */
export function parseEnvelope(bodyText) {
    if (typeof bodyText !== 'string' || bodyText.length === 0 || bodyText.length > MAX_BODY_CHARS) return null;
    try {
        const value = JSON.parse(bodyText);
        if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.success === 'boolean') return value;
    } catch {
        // not JSON
    }
    return null;
}

const safeCode = (v) => (typeof v === 'string' && /^[A-Z0-9_]{3,64}$/.test(v) ? v : undefined);

/** Only whitelisted, primitive fields of the sync summary are ever surfaced in logs. */
export function extractCounters(data) {
    const out = {};
    if (!data || typeof data !== 'object') return out;
    if (typeof data.runId === 'string' && /^[\w.-]{1,64}$/.test(data.runId)) out.runId = data.runId;
    if (data.trigger === 'scheduled' || data.trigger === 'manual') out.trigger = data.trigger;
    for (const key of COUNTER_KEYS) if (Number.isFinite(data[key])) out[key] = data[key];
    const diagnostics = data.diagnostics;
    if (diagnostics && typeof diagnostics === 'object') {
        if (Number.isFinite(diagnostics.providerFallbacks)) out.providerFallbacks = diagnostics.providerFallbacks;
        if (Number.isFinite(diagnostics.coveredQuotaErrors)) out.coveredQuotaErrors = diagnostics.coveredQuotaErrors;
    }
    if (Array.isArray(data.errors)) {
        out.errorCount = data.errors.length;
        const kinds = {};
        for (const e of data.errors) {
            const kind = typeof e?.kind === 'string' && /^[a-z_]{1,40}$/.test(e.kind) ? e.kind : 'other';
            kinds[kind] = (kinds[kind] || 0) + 1;
        }
        out.errorKinds = kinds;
    }
    return out;
}

function extractQuota(details) {
    const out = {};
    if (!details || typeof details !== 'object') return out;
    if (typeof details.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(details.date)) out.date = details.date;
    if (Number.isFinite(details.used)) out.used = details.used;
    if (Number.isFinite(details.dailyLimit)) out.dailyLimit = details.dailyLimit;
    if (typeof details.reason === 'string' && /^[\w -]{1,40}$/.test(details.reason)) out.reason = details.reason;
    return out;
}

/**
 * Maps one HTTP response to an outcome. `retryable` is true only for gateway-generated 502/503,
 * i.e. when the application provably never handled the request.
 */
export function classifyResponse(status, bodyText) {
    const envelope = parseEnvelope(bodyText);
    const base = { httpStatus: status, retryable: false };

    if (status >= 300 && status < 400) {
        return { ...base, outcome: 'unexpected_response', note: 'The backend answered with a redirect, which is not followed so the secret header cannot leak. Check BACKEND_API_URL.' };
    }

    if (!envelope) {
        if (status === 502 || status === 503) {
            return { ...base, outcome: 'backend_failed', retryable: true, gateway: true, note: `HTTP ${status} from a gateway or proxy (not the application): the backend is likely starting or restarting.` };
        }
        if (status === 429) {
            return { ...base, outcome: 'rate_limited', note: 'HTTP 429 without the backend\'s quota error code: a generic rate limit, not the SerpApi quota. Not retried.' };
        }
        if (status === 401 || status === 403) {
            return { ...base, outcome: 'auth_failed', note: `HTTP ${status} from a layer in front of the application. Check access rules and PRODUCT_SYNC_SECRET.` };
        }
        if (status >= 200 && status < 300) {
            return { ...base, outcome: 'unexpected_response', note: 'HTTP 2xx but the body is not the backend\'s JSON envelope, so the sync result cannot be confirmed.' };
        }
        if (status >= 500) {
            return { ...base, outcome: 'backend_failed', note: `HTTP ${status} without the backend's JSON envelope. Not retried (the sync may have partly run).` };
        }
        return { ...base, outcome: 'unexpected_response', note: `Unexpected HTTP ${status} without the backend's JSON envelope.` };
    }

    const code = safeCode(envelope.error?.code);
    const data = envelope.data && typeof envelope.data === 'object' ? envelope.data : undefined;

    if (status >= 200 && status < 300) {
        if (envelope.success !== true || !data) {
            return { ...base, outcome: 'unexpected_response', note: 'HTTP 2xx but the envelope has no data.' };
        }
        if (data.status === 'completed') return { ...base, outcome: 'completed', data };
        if (data.status === 'partial') return { ...base, outcome: 'partial', data };
        return { ...base, outcome: 'unexpected_response', data, note: `HTTP 2xx with unrecognised sync status "${sanitizeText(data.status, 32)}".` };
    }
    if (status === 401 || status === 403) {
        return { ...base, outcome: 'auth_failed', code, note: 'The backend rejected PRODUCT_SYNC_SECRET. Check that the GitHub secret matches the backend value. Not retried.' };
    }
    if (status === 409) {
        return { ...base, outcome: 'busy', code, note: 'The backend lock is held by another sync run. This run did not start a sync.' };
    }
    if (status === 429) {
        if (code === 'SERPAPI_DAILY_LIMIT_REACHED') {
            return { ...base, outcome: 'quota_exhausted', code, quota: extractQuota(envelope.error?.details), note: 'The daily SerpApi quota is spent and the Serper fallback did not cover this run. No products were synced. Not retried.' };
        }
        return { ...base, outcome: 'rate_limited', code, note: 'HTTP 429 without the quota error code: a generic rate limit. Not retried.' };
    }
    if (status === 503 && (code === 'PRODUCT_SYNC_NOT_CONFIGURED' || code === 'SERPAPI_NOT_CONFIGURED')) {
        return { ...base, outcome: 'not_configured', code, note: 'The backend reports product sync is not configured (missing server-side secret or SerpApi key). Fix it in the backend environment; retrying will not help.' };
    }
    if (status >= 500) {
        const reason = data && typeof data.reason === 'string' ? sanitizeText(data.reason, 300) : undefined;
        return { ...base, outcome: 'backend_failed', code, data, reason, note: `The backend reported a failure (HTTP ${status}). Not retried: the run may have spent provider quota.` };
    }
    return { ...base, outcome: 'unexpected_response', code, note: `Unexpected HTTP ${status}.` };
}

// ---------------------------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------------------------

function networkCode(err) {
    const cause = err?.cause;
    const raw = cause?.code || (Array.isArray(cause?.errors) && cause.errors[0]?.code) || err?.code;
    return typeof raw === 'string' && /^[A-Z0-9_]{1,40}$/.test(raw) ? raw : 'UNKNOWN';
}

const isTimeout = (err) => err?.name === 'TimeoutError' || err?.name === 'AbortError';

/** One HTTP attempt. Never throws and never exposes the URL or headers in its result. */
async function attempt(fetchImpl, url, init, timeoutMs, now) {
    const started = now();
    try {
        const res = await fetchImpl(url, {
            ...init,
            // 'manual': never follow redirects, so the secret header cannot be forwarded to another host.
            redirect: 'manual',
            signal: AbortSignal.timeout(timeoutMs),
        });
        const bodyText = await res.text();
        return { kind: 'response', status: res.status, bodyText, durationMs: now() - started };
    } catch (err) {
        if (isTimeout(err)) return { kind: 'timeout', durationMs: now() - started };
        return { kind: 'network', code: networkCode(err), durationMs: now() - started };
    }
}

// ---------------------------------------------------------------------------------------------
// Main flow
// ---------------------------------------------------------------------------------------------

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function defaultIo(env) {
    return {
        out: (line) => console.log(line),
        appendSummary: (markdown) => {
            if (!env.GITHUB_STEP_SUMMARY) return;
            try {
                fs.appendFileSync(env.GITHUB_STEP_SUMMARY, markdown);
            } catch {
                // The summary is a convenience; never fail the sync because it cannot be written.
            }
        },
    };
}

/**
 * Runs the whole trigger. Dependencies are injectable so tests need no real clock or network.
 * @returns {Promise<{ exitCode: number, outcome: string, attempts: number }>}
 */
export async function runProductSync({
    env = process.env,
    fetchImpl = globalThis.fetch,
    sleep = defaultSleep,
    now = Date.now,
    io = defaultIo(env),
    tuning = parseTuning(env),
} = {}) {
    const secrets = [];
    const scrub = (text, max) => sanitizeText(redact(text, secrets), max);
    const log = (message) => io.out(`[${new Date(now()).toISOString()}] ${scrub(message, 600)}`);
    const annotate = (level, title, message) =>
        io.out(`::${level} title=${escapeCommandProperty(scrub(title, 120))}::${escapeCommandData(scrub(message, 600))}`);

    const startedAt = now();
    const deadline = startedAt + tuning.timeBudgetMs;
    const eventName = sanitizeText(env.GITHUB_EVENT_NAME || 'unknown', 40);
    const trigger = env.GITHUB_EVENT_NAME === 'schedule' ? 'scheduled' : 'manual';
    let attempts = 0;

    const finish = (outcomeKey, info = {}) => {
        const outcome = OUTCOMES[outcomeKey];
        const counters = extractCounters(info.data);
        const durationS = ((now() - startedAt) / 1000).toFixed(1);
        log(`RESULT: ${outcome.label}`);
        if (info.note) log(`Detail: ${info.note}`);
        if (info.code) log(`Backend error code: ${info.code}`);
        if (info.reason) log(`Backend reason: ${info.reason}`);
        if (info.quota && Object.keys(info.quota).length) log(`Quota: ${JSON.stringify(info.quota)}`);
        if (Object.keys(counters).length) log(`Summary: ${JSON.stringify(counters)}`);
        if (counters.providerFallbacks > 0 && (outcomeKey === 'completed' || outcomeKey === 'partial')) {
            annotate('notice', 'Product sync used the Serper fallback', `SerpApi was blocked or rate limited; ${counters.providerFallbacks} fallback search(es) ran on Serper.`);
        }
        annotate(outcome.level, `Product sync: ${outcome.label}`, info.note || outcome.label);
        const rows = [
            ['Outcome', outcome.label],
            ['HTTP status', info.httpStatus ?? 'no response'],
            ['Trigger', `${eventName} (x-sync-trigger: ${trigger})`],
            ['Sync request attempts', attempts],
            ['Duration', `${durationS}s`],
            ...Object.entries(counters).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v]),
        ];
        const md = [`### Product sync: ${outcome.label}`, '', '| Field | Value |', '| --- | --- |',
        ...rows.map(([k, v]) => `| ${scrub(k, 60)} | ${scrub(v, 200)} |`),
        ...(info.note ? ['', scrub(info.note, 600)] : []), '', ''].join('\n');
        io.appendSummary(md);
        return { exitCode: outcome.exitCode, outcome: outcomeKey, attempts };
    };

    log(`Product sync started (event: ${eventName}, trigger header: ${trigger}).`);

    // --- configuration (names only, never values) ---
    const rawUrl = (env.BACKEND_API_URL ?? '').trim();
    const secret = (env.PRODUCT_SYNC_SECRET ?? '').trim();
    secrets.push(rawUrl, secret);
    const missing = [!rawUrl && 'BACKEND_API_URL', !secret && 'PRODUCT_SYNC_SECRET'].filter(Boolean);
    if (missing.length) {
        return finish('config_error', { note: `Missing GitHub Actions secret(s): ${missing.join(', ')}.` });
    }
    if (typeof fetchImpl !== 'function') {
        return finish('config_error', { note: 'This Node.js runtime has no global fetch (Node 18 or newer is required).' });
    }
    if (!/^[\x20-\x7e]+$/.test(secret)) {
        return finish('config_error', { note: 'PRODUCT_SYNC_SECRET contains characters that are not valid in an HTTP header.' });
    }
    const target = resolveBackendBase(rawUrl);
    if (!target.ok) return finish('config_error', { note: target.reason });
    secrets.push(target.base, target.host);
    log('Configuration check passed (secrets present; values are never printed).');

    // --- warm-up (idempotent GET, safe to retry) ---
    let warm = false;
    for (let i = 1; i <= tuning.warmupAttempts && !warm; i += 1) {
        if (deadline - now() < MIN_ATTEMPT_MS) break;
        const r = await attempt(fetchImpl, `${target.base}/api/health`, { method: 'GET', headers: { accept: 'application/json' } },
            Math.min(tuning.warmupTimeoutMs, deadline - now()), now);
        if (r.kind === 'response' && r.status >= 200 && r.status < 300) {
            warm = true;
            log(`Warm-up ${i}/${tuning.warmupAttempts}: backend reachable (HTTP ${r.status}, ${(r.durationMs / 1000).toFixed(1)}s).`);
        } else {
            const what = r.kind === 'response' ? `HTTP ${r.status}` : r.kind === 'timeout' ? 'timed out' : `network error ${r.code}`;
            log(`Warm-up ${i}/${tuning.warmupAttempts}: not ready (${what}).`);
            if (i < tuning.warmupAttempts) await sleep(tuning.warmupDelayMs);
        }
    }
    if (!warm) log('Warm-up did not confirm the backend is up; still trying the sync request.');

    // --- sync request (bounded retries, only when the request provably did not reach the app) ---
    const maxAttempts = tuning.retryDelaysMs.length + 1;
    const syncUrl = `${target.base}/api/product-sync/run`;
    const init = {
        method: 'POST',
        headers: {
            'x-product-sync-secret': secret,
            'x-sync-trigger': trigger,
            'content-type': 'application/json',
            accept: 'application/json',
        },
    };

    let lastFailure;
    while (attempts < maxAttempts) {
        const remaining = deadline - now();
        if (remaining < MIN_ATTEMPT_MS) {
            return finish('budget_exhausted', { note: `Stopped after ${attempts} attempt(s): not enough of the ${Math.round(tuning.timeBudgetMs / 1000)}s time budget left for another request.` });
        }
        attempts += 1;
        const timeoutMs = Math.min(tuning.requestTimeoutMs, remaining);
        log(`Sync request attempt ${attempts}/${maxAttempts} (timeout ${Math.round(timeoutMs / 1000)}s).`);
        const r = await attempt(fetchImpl, syncUrl, init, timeoutMs, now);

        let retryable = false;
        if (r.kind === 'timeout') {
            // The backend may still be running the sync. Retrying could start a second one.
            return finish('timeout', { note: `No complete response within ${Math.round(timeoutMs / 1000)}s. The sync may still be running on the backend; NOT retried to avoid a duplicate run. Check the backend logs (product_sync_completed / product_sync_failed) or GET /api/product-sync/status.` });
        }
        if (r.kind === 'network') {
            retryable = SAFE_NETWORK_CODES.has(r.code);
            lastFailure = { outcome: 'network_error', note: `Could not reach the backend (network error ${r.code}).${retryable ? '' : ' Not retried: the request may have been delivered.'}` };
            log(`Backend reached: no. Network error ${r.code} after ${(r.durationMs / 1000).toFixed(1)}s.`);
        } else {
            log(`Backend reached: yes. HTTP ${r.status} in ${(r.durationMs / 1000).toFixed(1)}s.`);
            const c = classifyResponse(r.status, r.bodyText);
            if (!c.retryable) return finish(c.outcome, c);
            retryable = true;
            lastFailure = { outcome: c.outcome, httpStatus: c.httpStatus, note: c.note };
        }

        if (!retryable) return finish(lastFailure.outcome, lastFailure);
        if (attempts >= maxAttempts) {
            return finish(lastFailure.outcome, { ...lastFailure, note: `${lastFailure.note} Gave up after ${attempts} attempt(s).` });
        }
        const delay = tuning.retryDelaysMs[attempts - 1];
        if (deadline - (now() + delay) < MIN_ATTEMPT_MS) {
            return finish(lastFailure.outcome, { ...lastFailure, note: `${lastFailure.note} No time budget left for another attempt.` });
        }
        log(`Transient failure (request did not reach the application). Retrying in ${Math.round(delay / 1000)}s.`);
        await sleep(delay);
    }
    return finish(lastFailure?.outcome ?? 'unexpected_response', lastFailure ?? {});
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
    runProductSync().then(
        (result) => { process.exitCode = result.exitCode; },
        (err) => {
            // Print only the error class: its message could contain request details.
            console.log(`::error title=Product sync script crashed::${escapeCommandData(sanitizeText(err?.name || 'Error', 60))}`);
            process.exitCode = 1;
        },
    );
}