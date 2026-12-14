import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createUserRateLimiter } from '../src/middleware/userRateLimit.js';

// A tiny app: a fake auth step sets req.user from the x-test-uid header, then the limiter runs.
function buildApp(limiter) {
    const app = express();
    app.use((req, _res, next) => {
        req.user = { uid: req.headers['x-test-uid'] || 'anon' };
        next();
    });
    app.post('/limited', limiter, (_req, res) => res.json({ success: true }));
    return app;
}

async function withServer(app, fn) {
    const server = app.listen(0);
    const { port } = server.address();
    try {
        return await fn(`http://127.0.0.1:${port}`);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

const post = (base, uid) =>
    fetch(`${base}/limited`, { method: 'POST', headers: { 'x-test-uid': uid } });

test('a user is blocked after the limit with a RATE_LIMITED error body', async () => {
    const limiter = createUserRateLimiter({ name: 'test-a', windowMs: 60_000, max: 2 });
    await withServer(buildApp(limiter), async (base) => {
        assert.equal((await post(base, 'alice')).status, 200);
        assert.equal((await post(base, 'alice')).status, 200);
        const blocked = await post(base, 'alice');
        assert.equal(blocked.status, 429);
        const body = await blocked.json();
        assert.equal(body.success, false);
        assert.equal(body.error.code, 'RATE_LIMITED');
    });
});

test("one user's limit does not affect another user on the same address", async () => {
    const limiter = createUserRateLimiter({ name: 'test-b', windowMs: 60_000, max: 1 });
    await withServer(buildApp(limiter), async (base) => {
        assert.equal((await post(base, 'carol')).status, 200);
        assert.equal((await post(base, 'carol')).status, 429);
        assert.equal((await post(base, 'dave')).status, 200);
    });
});

test('separate limiters keep separate budgets for the same user', async () => {
    const first = createUserRateLimiter({ name: 'test-c1', windowMs: 60_000, max: 1 });
    const second = createUserRateLimiter({ name: 'test-c2', windowMs: 60_000, max: 1 });
    await withServer(buildApp(first), async (base) => {
        assert.equal((await post(base, 'erin')).status, 200);
        assert.equal((await post(base, 'erin')).status, 429);
    });
    await withServer(buildApp(second), async (base) => {
        assert.equal((await post(base, 'erin')).status, 200);
    });
});