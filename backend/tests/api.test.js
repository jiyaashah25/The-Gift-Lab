import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import { isFirebaseInitialized } from '../src/config/firebaseAdmin.js';

function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('GET /api/health returns 200 and integration status flags', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
    assert.ok('integrations' in body.data);
  } finally {
    server.close();
  }
});

test('Protected endpoints reject unauthenticated requests with 401', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const endpoints = [
      ['GET', '/api/users/me'],
      ['POST', '/api/gifts/recommend'],
      ['GET', '/api/gifts/search-history'],
      ['GET', '/api/gifts/search-history/search-123'],
      ['GET', '/api/wishlist'],
      ['GET', '/api/plans'],
      ['GET', '/api/occasions'],
      ['GET', '/api/reminders/upcoming'],
      ['POST', '/api/emails/test'],
    ];

    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({}) : undefined,
      });
      assert.equal(res.status, 401, `${method} ${path} should return 401 without Bearer token`);
    }

    const invalidTokenRes = await fetch(`${baseUrl}/api/users/me`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    if (isFirebaseInitialized()) {
      // Firebase is up, so a token it cannot verify must be rejected as 401.
      assert.equal(invalidTokenRes.status, 401, 'Invalid Bearer token should return 401');
    } else {
      // No Firebase credentials (e.g. a fresh clone without .env): the backend cannot verify any token,
      // so it must say so with 503 rather than pretend the token was wrong.
      const body = await invalidTokenRes.json();
      assert.equal(invalidTokenRes.status, 503);
      assert.equal(body.error.code, 'FIREBASE_NOT_CONFIGURED');
    }
  } finally {
    server.close();
  }
});