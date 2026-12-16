import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import {
    SHARE_TTL_MS,
    buildShareFields,
    buildUnshareFields,
    isShareActive,
} from '../src/services/sharing/shareRules.js';

const NOW = Date.parse('2026-12-16T12:00:00Z');

test('a share lasts 30 days from the moment it is created', () => {
    const { sharedUntil } = buildShareFields(NOW);
    assert.equal(Date.parse(sharedUntil) - NOW, SHARE_TTL_MS);
    assert.equal(SHARE_TTL_MS, 30 * 24 * 60 * 60 * 1000);
});

test('an active share is visible; unshared, missing or expired ones are not', () => {
    assert.equal(isShareActive({ sharedUntil: buildShareFields(NOW).sharedUntil }, NOW), true);
    assert.equal(isShareActive({}, NOW), false, 'never shared');
    assert.equal(isShareActive({ sharedUntil: null }, NOW), false, 'unshared');
    assert.equal(isShareActive(undefined, NOW), false, 'no document');
    const expired = new Date(NOW - 1).toISOString();
    assert.equal(isShareActive({ sharedUntil: expired }, NOW), false, 'expired');
    assert.equal(isShareActive({ sharedUntil: 'not-a-date' }, NOW), false, 'malformed');
});

test('unsharing clears visibility immediately', () => {
    const data = { ...buildUnshareFields() };
    assert.equal(isShareActive(data, NOW), false);
});

test('share and unshare endpoints require sign-in', async () => {
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        const share = await fetch(`${base}/api/gifts/search-history/abc/share`, { method: 'POST' });
        const unshare = await fetch(`${base}/api/gifts/search-history/abc/share`, { method: 'DELETE' });
        assert.equal(share.status, 401);
        assert.equal(unshare.status, 401);
    } finally {
        server.close();
    }
});