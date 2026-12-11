import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
    DEFAULTS,
    OUTCOMES,
    classifyResponse,
    parseTuning,
    redact,
    resolveBackendBase,
    runProductSync,
    sanitizeText,
} from '../../.github/scripts/trigger-product-sync.mjs';

// Tests for the scheduled product-sync GitHub Actions workflow and the script it runs.
// Everything runs against local loopback servers: no SerpApi/Serper calls, no real backend, no real secrets.

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'product-sync-cron.yml');
const REMINDERS_WORKFLOW_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'reminders-cron.yml');
const SCRIPT_PATH = path.join(REPO_ROOT, '.github', 'scripts', 'trigger-product-sync.mjs');

const SECRET = 'test-secret-ZxQ9-do-not-leak-7731';
const FAST = { warmupAttempts: 2, warmupTimeoutMs: 2000, warmupDelayMs: 0, requestTimeoutMs: 2000, retryDelaysMs: [10, 10], timeBudgetMs: 600_000 };

const readText = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

// --- mock backend ---------------------------------------------------------------------------

async function startBackend(syncHandler) {
    const requests = [];
    const server = http.createServer((req, res) => {
        requests.push({ method: req.method, url: req.url, headers: req.headers });
        if (req.method === 'GET' && req.url === '/api/health') return sendJson(res, 200, { success: true, data: { status: 'ok' } });
        return syncHandler(req, res);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    return {
        url: `http://127.0.0.1:${port}`,
        host: `127.0.0.1:${port}`,
        requests,
        posts: () => requests.filter((r) => r.method === 'POST'),
        close: async () => {
            server.closeAllConnections?.();
            await new Promise((resolve) => server.close(resolve));
        },
    };
}

function sendJson(res, status, body) {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
}

const summaryOf = (overrides = {}) => ({
    runId: 'run-123',
    trigger: 'scheduled',
    status: 'completed',
    searchesAttempted: 4,
    searchesSucceeded: 4,
    productsDiscovered: 12,
    accepted: 9,
    created: 5,
    updated: 2,
    unchanged: 2,
    skipped: 3,
    persistenceFailures: 0,
    errors: [],
    diagnostics: { providerFallbacks: 0 },
    ...overrides,
});
const ok200 = (data) => (_req, res) => sendJson(res, 200, { success: true, data });

async function withBackend(syncHandler, fn) {
    const backend = await startBackend(syncHandler);
    try {
        return await fn(backend);
    } finally {
        await backend.close();
    }
}

/** Runs the script's main flow in-process with a captured log and a no-wait sleep. */
async function run(url, { env = {}, tuning = {}, fetchImpl, now } = {}) {
    const lines = [];
    const summaries = [];
    const sleeps = [];
    const result = await runProductSync({
        env: { BACKEND_API_URL: url, PRODUCT_SYNC_SECRET: SECRET, GITHUB_EVENT_NAME: 'schedule', ...env },
        io: { out: (line) => lines.push(line), appendSummary: (md) => summaries.push(md) },
        sleep: async (ms) => { sleeps.push(ms); },
        tuning: { ...FAST, ...tuning },
        ...(fetchImpl ? { fetchImpl } : {}),
        ...(now ? { now } : {}),
    });
    return { ...result, lines, output: lines.join('\n'), summary: summaries.join('\n'), sleeps };
}

function assertNoSensitiveValues(output, backend) {
    assert.ok(!output.includes(SECRET), 'the sync secret must never appear in the output');
    if (backend) {
        assert.ok(!output.includes(backend.url), 'the backend URL must never appear in the output');
        assert.ok(!output.includes(backend.host), 'the backend host must never appear in the output');
    }
    assert.ok(!/x-product-sync-secret/i.test(output), 'auth header names/values must never appear in the output');
}

async function closedPortUrl() {
    const server = http.createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    await new Promise((resolve) => server.close(resolve));
    return `http://127.0.0.1:${port}`;
}

function runCli(env, timeoutMs = 20_000) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [SCRIPT_PATH], {
            env: { PATH: process.env.PATH, ...env },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        child.stdout.on('data', (d) => { output += d; });
        child.stderr.on('data', (d) => { output += d; });
        const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('CLI run exceeded test timeout')); }, timeoutMs);
        child.on('close', (code) => { clearTimeout(timer); resolve({ code, output }); });
    });
}

// ---------------------------------------------------------------------------------------------
// Static checks on the workflow file (structural text checks; no YAML dependency in this repo)
// ---------------------------------------------------------------------------------------------

test('workflow keeps the daily 09:30 IST schedule and manual dispatch', () => {
    const yml = readText(WORKFLOW_PATH);
    assert.match(yml, /^on:\n {2}schedule:\n(?: {4}#.*\n)* {4}- cron: '0 4 \* \* \*'\n {2}workflow_dispatch:/m);
});

test('workflow serialises syncs: one static concurrency group and never cancels a running sync', () => {
    const yml = readText(WORKFLOW_PATH);
    assert.match(yml, /^concurrency:\n {2}group: product-discovery-sync\n {2}cancel-in-progress: false$/m);
    assert.ok(!/cancel-in-progress:\s*true/i.test(yml), 'a running sync must never be cancelled by a newer run');
    assert.ok(!/group:.*\$\{\{/.test(yml), 'the group must be static so scheduled and manual runs share it');
    // Reminders target a different endpoint, so they must not queue behind product syncs.
    const reminders = readText(REMINDERS_WORKFLOW_PATH);
    assert.ok(!reminders.includes('group: product-discovery-sync'));
});

test('workflow has a job timeout that leaves headroom over the script time budget', () => {
    const yml = readText(WORKFLOW_PATH);
    const minutes = Number(yml.match(/^ {4}timeout-minutes: (\d+)$/m)?.[1]);
    assert.ok(Number.isInteger(minutes) && minutes <= 30, 'timeout-minutes must be set and bounded');
    assert.ok(minutes * 60_000 > DEFAULTS.timeBudgetMs, 'job timeout must exceed the script time budget so the script reports first');
    const worstCaseWarmupMs = DEFAULTS.warmupAttempts * DEFAULTS.warmupTimeoutMs;
    assert.ok(worstCaseWarmupMs < DEFAULTS.timeBudgetMs, 'warm-up alone must not consume the whole time budget');
});

test('workflow exposes secrets only through step env, never in commands, URLs or debug output', () => {
    const yml = readText(WORKFLOW_PATH);
    const secretLines = yml.split('\n').filter((l) => l.includes('secrets.'));
    assert.deepEqual(
        secretLines.map((l) => l.trim()).sort(),
        ['BACKEND_API_URL: ${{ secrets.BACKEND_API_URL }}', 'PRODUCT_SYNC_SECRET: ${{ secrets.PRODUCT_SYNC_SECRET }}'],
    );
    const runLines = yml.split('\n').filter((l) => /^\s+run:/.test(l));
    assert.deepEqual(runLines.map((l) => l.trim()), ['run: node .github/scripts/trigger-product-sync.mjs']);
    assert.ok(!/\bcurl\b|set -x|--verbose|\bxtrace\b|ACTIONS_STEP_DEBUG|echo .*SECRET/i.test(yml));
});

test('workflow uses least privilege and a pinned, credential-free checkout', () => {
    const yml = readText(WORKFLOW_PATH);
    assert.match(yml, /^permissions:\n {2}contents: read$/m);
    const uses = [...yml.matchAll(/^\s+uses: (\S+)/gm)].map((m) => m[1]);
    assert.ok(uses.length > 0);
    for (const ref of uses) assert.match(ref, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${ref} must be pinned to a full commit SHA`);
    assert.match(yml, /persist-credentials: false/);
    assert.match(yml, /sparse-checkout: \.github\/scripts/);
    assert.ok(fs.existsSync(SCRIPT_PATH), 'the script the workflow runs must exist');
});

// ---------------------------------------------------------------------------------------------
// Pure unit tests
// ---------------------------------------------------------------------------------------------

test('classifyResponse maps every backend contract case to the right outcome', () => {
    const env = (status, extra = {}) => JSON.stringify({ success: true, data: { status, ...extra } });
    const err = (code, details) => JSON.stringify({ success: false, error: { code, message: 'x', ...(details ? { details } : {}) } });
    const cases = [
        [200, env('completed'), 'completed', false],
        [200, env('completed', { diagnostics: { providerFallbacks: 2 } }), 'completed', false],
        [200, env('partial'), 'partial', false],
        [200, env('quota-exhausted'), 'unexpected_response', false],
        [200, '{"success":true}', 'unexpected_response', false],
        [200, '<html>ok</html>', 'unexpected_response', false],
        [200, '', 'unexpected_response', false],
        [409, err('SYNC_ALREADY_RUNNING'), 'busy', false],
        [429, err('SERPAPI_DAILY_LIMIT_REACHED', { date: '2026-12-11', used: 4, dailyLimit: 4 }), 'quota_exhausted', false],
        [429, err('SOMETHING_ELSE'), 'rate_limited', false],
        [429, 'Too many requests, please try again later.', 'rate_limited', false],
        [401, err('UNAUTHORIZED'), 'auth_failed', false],
        [403, err('FORBIDDEN'), 'auth_failed', false],
        [503, err('PRODUCT_SYNC_NOT_CONFIGURED'), 'not_configured', false],
        [503, err('SERPAPI_NOT_CONFIGURED'), 'not_configured', false],
        [503, err('SOMETHING_ELSE'), 'backend_failed', false],
        [502, env('failed', { reason: 'boom' }), 'backend_failed', false],
        [500, err('INTERNAL_ERROR'), 'backend_failed', false],
        [502, '<html>Bad gateway</html>', 'backend_failed', true],
        [503, 'Service Unavailable', 'backend_failed', true],
        [504, '<html>Gateway timeout</html>', 'backend_failed', false],
        [301, '', 'unexpected_response', false],
        [404, err('NOT_FOUND'), 'unexpected_response', false],
    ];
    for (const [status, body, outcome, retryable] of cases) {
        const result = classifyResponse(status, body);
        assert.equal(result.outcome, outcome, `HTTP ${status} ${body.slice(0, 40)}`);
        assert.equal(result.retryable, retryable, `retryable for HTTP ${status} ${body.slice(0, 40)}`);
    }
});

test('only completed, partial and busy outcomes pass the job; a quota response never does', () => {
    const passing = Object.entries(OUTCOMES).filter(([, o]) => o.exitCode === 0).map(([k]) => k).sort();
    assert.deepEqual(passing, ['busy', 'completed', 'partial']);
    assert.equal(OUTCOMES.quota_exhausted.exitCode, 1);
    assert.ok(!OUTCOMES.quota_exhausted.label.includes('COMPLETED'));
});

test('resolveBackendBase normalises like the old workflow and rejects unsafe URLs without echoing them', () => {
    for (const raw of ['https://api.example.com', 'https://api.example.com/', 'https://api.example.com/api', 'https://api.example.com/api/', ' https://api.example.com/api \n']) {
        assert.deepEqual(resolveBackendBase(raw), { ok: true, base: 'https://api.example.com', host: 'api.example.com' }, raw);
    }
    assert.equal(resolveBackendBase('https://example.com/prefix/api').base, 'https://example.com/prefix');
    assert.equal(resolveBackendBase('http://127.0.0.1:8080/api').ok, true);
    const bad = ['http://api.example.com', 'ftp://api.example.com', 'not a url', '', 'https://user:pw@api.example.com', 'https://api.example.com/api?key=hunter2', 'https://api.example.com/#token=hunter2'];
    for (const raw of bad) {
        const result = resolveBackendBase(raw);
        assert.equal(result.ok, false, raw);
        assert.ok(!/hunter2|user:pw|api\.example\.com/.test(result.reason), 'rejection reasons must not echo the URL');
    }
});

test('sanitizeText and redact neutralise control characters, workflow commands and secrets', () => {
    assert.equal(sanitizeText('a\n::set-output name=x::y\r\nb'), 'a ::set-output name=x::y b');
    assert.equal(sanitizeText('x'.repeat(500), 10), `${'x'.repeat(10)}…`);
    assert.equal(redact('token=abcd1234 abcd1234', ['abcd1234']), 'token=*** ***');
    assert.equal(redact('keep me', ['', 'ab', undefined]), 'keep me');
});

test('parseTuning clamps overrides so retries and timeouts stay bounded', () => {
    assert.deepEqual(parseTuning({}), { ...DEFAULTS, retryDelaysMs: [...DEFAULTS.retryDelaysMs] });
    assert.equal(DEFAULTS.retryDelaysMs.length + 1, 3, 'default is at most 3 sync attempts');
    const hostile = parseTuning({
        PRODUCT_SYNC_RETRY_DELAYS_MS: '1,1,1,1,1,1,1,1,1,1',
        PRODUCT_SYNC_WARMUP_ATTEMPTS: '99999',
        PRODUCT_SYNC_REQUEST_TIMEOUT_MS: '99999999',
        PRODUCT_SYNC_TIME_BUDGET_MS: '-5',
    });
    assert.deepEqual(hostile.retryDelaysMs, [...DEFAULTS.retryDelaysMs]);
    assert.equal(hostile.warmupAttempts, DEFAULTS.warmupAttempts);
    assert.equal(hostile.requestTimeoutMs, DEFAULTS.requestTimeoutMs);
    assert.equal(hostile.timeBudgetMs, DEFAULTS.timeBudgetMs);
    assert.deepEqual(parseTuning({ PRODUCT_SYNC_RETRY_DELAYS_MS: '5, 10' }).retryDelaysMs, [5, 10]);
});

// ---------------------------------------------------------------------------------------------
// Scenarios against a local mock backend
// ---------------------------------------------------------------------------------------------

test('successful sync: HTTP 200 completed passes, sends the secret only as a header, and logs a diagnostic summary', async () => {
    await withBackend(ok200(summaryOf()), async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 0);
        assert.equal(r.outcome, 'completed');
        assert.equal(backend.posts().length, 1);
        assert.equal(backend.requests[0].url, '/api/health', 'warm-up comes first');
        const post = backend.posts()[0];
        assert.equal(post.url, '/api/product-sync/run', 'no query string: the secret must not travel in the URL');
        assert.equal(post.headers['x-product-sync-secret'], SECRET);
        assert.equal(post.headers['x-sync-trigger'], 'scheduled');
        assert.match(r.output, /Product sync started/);
        assert.match(r.output, /Backend reached: yes\. HTTP 200/);
        assert.match(r.output, /RESULT: COMPLETED/);
        assert.match(r.output, /"productsDiscovered":12/);
        assert.match(r.summary, /COMPLETED/);
        assertNoSensitiveValues(r.output + r.summary, backend);
    });
});

test('manual workflow_dispatch runs are labelled manual, not scheduled', async () => {
    await withBackend(ok200(summaryOf({ trigger: 'manual' })), async (backend) => {
        const r = await run(backend.url, { env: { GITHUB_EVENT_NAME: 'workflow_dispatch' } });
        assert.equal(r.exitCode, 0);
        assert.equal(backend.posts()[0].headers['x-sync-trigger'], 'manual');
    });
});

test('successful Serper fallback is reported as a success, not a failure', async () => {
    const fallback = summaryOf({ diagnostics: { providerFallbacks: 2, coveredQuotaErrors: 1 } });
    await withBackend(ok200(fallback), async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 0);
        assert.equal(r.outcome, 'completed');
        assert.match(r.output, /::notice title=Product sync used the Serper fallback::/);
        assert.ok(!/::error/.test(r.output));
        assert.equal(backend.posts().length, 1);
    });
});

// Workflow-command properties escape ':' as %3A and ',' as %2C, so titles are asserted in escaped form.
test('partial sync passes but raises a warning annotation', async () => {
    const partial = summaryOf({ status: 'partial', errors: [{ kind: 'timeout' }, { kind: 'timeout' }, { kind: 'rate_limited' }] });
    await withBackend(ok200(partial), async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 0);
        assert.equal(r.outcome, 'partial');
        assert.match(r.output, /::warning title=Product sync%3A PARTIAL/);
        assert.match(r.output, /"errorKinds":\{"timeout":2,"rate_limited":1\}/);
    });
});

test('quota response (HTTP 429 SERPAPI_DAILY_LIMIT_REACHED) is not a success and is never retried', async () => {
    const handler = (_req, res) => sendJson(res, 429, {
        success: false,
        error: { code: 'SERPAPI_DAILY_LIMIT_REACHED', message: 'limit', details: { date: '2026-12-11', used: 4, dailyLimit: 4 } },
    });
    await withBackend(handler, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(r.outcome, 'quota_exhausted');
        assert.equal(backend.posts().length, 1, 'a quota response must not be retried');
        assert.equal(r.sleeps.length, 0);
        assert.match(r.output, /RESULT: NOT SYNCED/);
        assert.ok(!/RESULT: COMPLETED/.test(r.output));
        assert.match(r.output, /"dailyLimit":4/);
        assert.match(r.output, /::error title=Product sync%3A NOT SYNCED/);
    });
});

test('a generic HTTP 429 from the API rate limiter is distinguished from the provider quota and not retried', async () => {
    await withBackend((_req, res) => { res.writeHead(429, { 'content-type': 'text/plain' }); res.end('Too many requests, please try again later.'); }, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(r.outcome, 'rate_limited');
        assert.equal(backend.posts().length, 1);
    });
});

test('HTTP 409 (another sync holds the backend lock) is a skip that never retries', async () => {
    await withBackend((_req, res) => sendJson(res, 409, { success: false, error: { code: 'SYNC_ALREADY_RUNNING', message: 'busy' } }), async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 0);
        assert.equal(r.outcome, 'busy');
        assert.equal(backend.posts().length, 1);
        assert.match(r.output, /::warning title=Product sync%3A SKIPPED/);
    });
});

test('authentication failures (401 and 403) fail immediately without retry or leaking the secret', async () => {
    for (const status of [401, 403]) {
        await withBackend((_req, res) => sendJson(res, status, { success: false, error: { code: 'UNAUTHORIZED', message: `Invalid secret ${SECRET}` } }), async (backend) => {
            const r = await run(backend.url);
            assert.equal(r.exitCode, 1, `HTTP ${status}`);
            assert.equal(r.outcome, 'auth_failed');
            assert.equal(backend.posts().length, 1);
            assert.match(r.output, /PRODUCT_SYNC_SECRET/);
            assertNoSensitiveValues(r.output + r.summary, backend);
        });
    }
});

test('backend not configured (HTTP 503 with an application error code) fails without retry', async () => {
    for (const code of ['PRODUCT_SYNC_NOT_CONFIGURED', 'SERPAPI_NOT_CONFIGURED']) {
        await withBackend((_req, res) => sendJson(res, 503, { success: false, error: { code, message: 'not configured' } }), async (backend) => {
            const r = await run(backend.url);
            assert.equal(r.exitCode, 1);
            assert.equal(r.outcome, 'not_configured');
            assert.equal(backend.posts().length, 1, 'an application 503 is not a transient gateway error');
            assert.match(r.output, new RegExp(code));
        });
    }
});

test('backend server failures fail without retrying, including the 502 summary body for failed runs', async () => {
    const failedRun = (_req, res) => sendJson(res, 502, { success: true, data: summaryOf({ status: 'failed', persistenceFailures: 3, reason: 'Firestore write failed' }) });
    await withBackend(failedRun, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(r.outcome, 'backend_failed');
        assert.equal(backend.posts().length, 1, 'a failed run may have spent provider quota; never re-send it');
        assert.match(r.output, /Backend reason: Firestore write failed/);
        assert.match(r.output, /"persistenceFailures":3/);
    });
    await withBackend((_req, res) => sendJson(res, 500, { success: false, error: { code: 'INTERNAL_ERROR', message: 'oops' } }), async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(backend.posts().length, 1);
    });
    await withBackend((_req, res) => { res.writeHead(504); res.end('Gateway Timeout'); }, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(backend.posts().length, 1, 'a 504 may mean the sync is still running; do not re-send');
    });
});

test('gateway 502/503 while the backend restarts is retried a bounded number of times and can recover', async () => {
    let calls = 0;
    const flaky = (_req, res) => {
        calls += 1;
        if (calls <= 2) { res.writeHead(503, { 'content-type': 'text/html' }); return res.end('<html>Service Unavailable</html>'); }
        return sendJson(res, 200, { success: true, data: summaryOf() });
    };
    await withBackend(flaky, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 0);
        assert.equal(backend.posts().length, 3);
        assert.equal(r.attempts, 3);
        assert.deepEqual(r.sleeps, [10, 10], 'uses the configured retry delays');
        assert.match(r.output, /Retrying in/);
        assert.match(r.output, /attempt 3\/3/);
    });
});

test('persistent gateway failure stops after exactly the maximum attempts (no infinite retry loop)', async () => {
    await withBackend((_req, res) => { res.writeHead(502, { 'content-type': 'text/html' }); res.end('<html>Bad Gateway</html>'); }, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(backend.posts().length, 3);
        assert.match(r.output, /Gave up after 3 attempt\(s\)/);
    });
});

test('network failure (connection refused) is retried a bounded number of times, then fails with a diagnostic', async () => {
    const url = await closedPortUrl();
    const r = await run(url);
    assert.equal(r.exitCode, 1);
    assert.equal(r.outcome, 'network_error');
    assert.equal(r.attempts, 3);
    assert.match(r.output, /Backend reached: no\. Network error ECONNREFUSED/);
    assert.match(r.output, /Warm-up 2\/2: not ready/);
    assert.ok(!r.output.includes(url) && !r.output.includes(new URL(url).host));
    assertNoSensitiveValues(r.output + r.summary);
});

test('a connection dropped after the request was sent is not retried (it may have been processed)', async () => {
    await withBackend((req) => { req.socket.destroy(); }, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assert.equal(r.outcome, 'network_error');
        assert.equal(backend.posts().length, 1);
        assert.equal(r.attempts, 1);
    });
});

test('request timeout fails without retry so a still-running sync is not duplicated', async () => {
    await withBackend(() => { /* never responds */ }, async (backend) => {
        const r = await run(backend.url, { tuning: { requestTimeoutMs: 300 } });
        assert.equal(r.exitCode, 1);
        assert.equal(r.outcome, 'timeout');
        assert.equal(backend.posts().length, 1);
        assert.equal(r.sleeps.length, 0);
        assert.match(r.output, /may still be running/);
        assert.match(r.output, /NOT retried/);
    });
});

test('invalid or unexpected response bodies are failures, never silent successes', async () => {
    const bodies = [
        ['text/html', '<html>hello</html>'],
        ['application/json', '{"success":true}'],
        ['application/json', '{"success":true,"data":{"status":"banana"}}'],
        ['application/json', '{"success":true,"data":{"status":"failed"}}'],
        ['application/json', '[]'],
        ['application/json', ''],
    ];
    for (const [type, body] of bodies) {
        await withBackend((_req, res) => { res.writeHead(200, { 'content-type': type }); res.end(body); }, async (backend) => {
            const r = await run(backend.url);
            assert.equal(r.exitCode, 1, `body: ${body}`);
            assert.equal(r.outcome, 'unexpected_response');
            assert.equal(backend.posts().length, 1);
        });
    }
});

test('redirects are not followed, so the secret header cannot be forwarded to another host', async () => {
    await withBackend(() => { throw new Error('redirect target must not be contacted'); }, async (target) => {
        await withBackend((_req, res) => { res.writeHead(301, { location: `${target.url}/api/product-sync/run` }); res.end(); }, async (origin) => {
            const r = await run(origin.url);
            assert.equal(r.exitCode, 1);
            assert.equal(r.outcome, 'unexpected_response');
            assert.equal(target.requests.length, 0, 'the redirect target received nothing');
            assert.match(r.output, /redirect/i);
        });
    });
});

test('configuration problems fail before any network request and never print values', async () => {
    const neverCalled = async () => { throw new Error('network must not be used'); };
    const missing = await run('', { env: { BACKEND_API_URL: '', PRODUCT_SYNC_SECRET: '' }, fetchImpl: neverCalled });
    assert.equal(missing.exitCode, 1);
    assert.equal(missing.outcome, 'config_error');
    assert.match(missing.output, /BACKEND_API_URL, PRODUCT_SYNC_SECRET/);

    const insecure = await run('http://api.example.com/api', { fetchImpl: neverCalled });
    assert.equal(insecure.outcome, 'config_error');
    assert.match(insecure.output, /https/);
    assertNoSensitiveValues(insecure.output);
    assert.ok(!insecure.output.includes('api.example.com'));

    const withQuery = await run('https://api.example.com/api?key=hunter2', { fetchImpl: neverCalled });
    assert.equal(withQuery.outcome, 'config_error');
    assert.ok(!withQuery.output.includes('hunter2'));

    const badSecret = await run('https://api.example.com', { env: { PRODUCT_SYNC_SECRET: 'bad\u00e9secret-value' }, fetchImpl: neverCalled });
    assert.equal(badSecret.outcome, 'config_error');
    assert.ok(!badSecret.output.includes('bad\u00e9secret-value'));
});

test('a hostile response cannot leak the secret or inject workflow commands into the log', async () => {
    const hostile = (_req, res) => sendJson(res, 502, {
        success: true,
        data: summaryOf({ status: 'failed', reason: `boom ${SECRET}\n::set-output name=pwn::1\n::add-mask::x\n::error::fake`, runId: 'run\n::warning::evil' }),
    });
    await withBackend(hostile, async (backend) => {
        const r = await run(backend.url);
        assert.equal(r.exitCode, 1);
        assertNoSensitiveValues(r.output + r.summary, backend);
        assert.match(r.output, /Backend reason: boom \*\*\*/);
        for (const line of r.lines) {
            if (line.startsWith('::')) assert.match(line, /^::(notice|warning|error) title=[^:]*::[^\n]*$/, `unexpected workflow command: ${line}`);
        }
        assert.ok(!r.lines.some((l) => /^::(set-output|add-mask)/.test(l)));
    });
});

test('network errors from fetch never leak the URL or secret even when the error text contains them', async () => {
    const leakyFetch = async (url) => {
        const cause = Object.assign(new Error(`connect failed to ${url} with ${SECRET}`), { code: 'ECONNREFUSED' });
        throw Object.assign(new TypeError(`fetch failed for ${url} ${SECRET}`), { cause });
    };
    const r = await run('https://api.example.com/api', { fetchImpl: leakyFetch });
    assert.equal(r.outcome, 'network_error');
    assertNoSensitiveValues(r.output + r.summary);
    assert.ok(!r.output.includes('api.example.com'));
});

test('time budget: no new attempt starts when it cannot finish, so the script always reports before the job timeout', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
        calls.push(init.method);
        return new Response('<html>Service Unavailable</html>', { status: 503 });
    };
    // Budget 40s, retry delay 20s: after the first attempt only 20s would remain, below the 30s minimum.
    const r = await run('https://api.example.com/api', {
        tuning: { timeBudgetMs: 40_000, retryDelaysMs: [20_000, 20_000], warmupAttempts: 1 },
        fetchImpl,
        now: () => 1_000_000,
    });
    assert.equal(r.exitCode, 1);
    assert.equal(calls.filter((m) => m === 'POST').length, 1);
    assert.match(r.output, /No time budget left for another attempt/);

    const exhausted = await run('https://api.example.com/api', { tuning: { timeBudgetMs: 1_000 }, fetchImpl });
    assert.equal(exhausted.outcome, 'budget_exhausted');
    assert.equal(calls.filter((m) => m === 'POST').length, 1, 'no POST is sent once the budget is gone');
});

test('two overlapping triggers: the backend lock turns the second into a skip, with no duplicate or retried requests', async () => {
    // Models the backend sync lock (HTTP 409). GitHub's own concurrency group cannot be exercised locally;
    // it is covered by the static workflow check above.
    let running = false;
    const lockingBackend = (_req, res) => {
        if (running) return sendJson(res, 409, { success: false, error: { code: 'SYNC_ALREADY_RUNNING', message: 'busy' } });
        running = true;
        setTimeout(() => { running = false; sendJson(res, 200, { success: true, data: summaryOf() }); }, 300);
    };
    await withBackend(lockingBackend, async (backend) => {
        const [a, b] = await Promise.all([run(backend.url), run(backend.url)]);
        assert.deepEqual([a.outcome, b.outcome].sort(), ['busy', 'completed']);
        assert.equal(a.exitCode, 0);
        assert.equal(b.exitCode, 0);
        assert.equal(backend.posts().length, 2, 'exactly one POST per trigger: nothing was retried');
    });
});

// ---------------------------------------------------------------------------------------------
// End-to-end through the real command line entry point (what the workflow executes)
// ---------------------------------------------------------------------------------------------

const cliEnv = (url, extra = {}) => ({
    BACKEND_API_URL: url,
    PRODUCT_SYNC_SECRET: SECRET,
    GITHUB_EVENT_NAME: 'schedule',
    PRODUCT_SYNC_WARMUP_ATTEMPTS: '2',
    PRODUCT_SYNC_WARMUP_DELAY_MS: '0',
    PRODUCT_SYNC_RETRY_DELAYS_MS: '10,10',
    PRODUCT_SYNC_REQUEST_TIMEOUT_MS: '3000',
    ...extra,
});

test('CLI: exit code 0 on success, writes a step summary, and prints no secrets', async () => {
    const summaryFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sync-summary-')), 'summary.md');
    await withBackend(ok200(summaryOf()), async (backend) => {
        const r = await runCli(cliEnv(backend.url, { GITHUB_STEP_SUMMARY: summaryFile }));
        assert.equal(r.code, 0, r.output);
        assert.match(r.output, /RESULT: COMPLETED/);
        assertNoSensitiveValues(r.output, backend);
        const summary = fs.readFileSync(summaryFile, 'utf8');
        assert.match(summary, /Product sync: COMPLETED/);
        assertNoSensitiveValues(summary, backend);
    });
});

test('CLI: non-zero exit code for quota, auth, server failure and an unreachable backend', async () => {
    const cases = [
        [(_req, res) => sendJson(res, 429, { success: false, error: { code: 'SERPAPI_DAILY_LIMIT_REACHED', message: 'x' } }), /NOT SYNCED/],
        [(_req, res) => sendJson(res, 401, { success: false, error: { code: 'UNAUTHORIZED', message: 'x' } }), /authentication rejected/],
        [(_req, res) => sendJson(res, 502, { success: true, data: summaryOf({ status: 'failed', reason: 'x' }) }), /FAILED \(backend or gateway error\)/],
    ];
    for (const [handler, expected] of cases) {
        await withBackend(handler, async (backend) => {
            const r = await runCli(cliEnv(backend.url));
            assert.equal(r.code, 1, r.output);
            assert.match(r.output, expected);
            assertNoSensitiveValues(r.output, backend);
        });
    }
    const unreachable = await runCli(cliEnv(await closedPortUrl()));
    assert.equal(unreachable.code, 1, unreachable.output);
    assert.match(unreachable.output, /could not reach the backend/);
});

test('CLI: missing secrets fail fast with the variable names only', async () => {
    const r = await runCli({ GITHUB_EVENT_NAME: 'schedule' });
    assert.equal(r.code, 1);
    assert.match(r.output, /Missing GitHub Actions secret\(s\): BACKEND_API_URL, PRODUCT_SYNC_SECRET/);
});