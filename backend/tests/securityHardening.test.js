import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { runScheduledReminders } from '../src/controllers/reminderController.js';
import { runProductSync } from '../src/controllers/productSyncController.js';
import { AppError } from '../src/utils/apiResponse.js';
import { secretsMatch } from '../src/utils/secretCompare.js';

const fakeRes = () => ({ status() { return this; }, json() { return this; } });

test('secretsMatch accepts only an exact match', () => {
    assert.equal(secretsMatch('abc-123-secret', 'abc-123-secret'), true);
    assert.equal(secretsMatch('abc-123-secreT', 'abc-123-secret'), false);
    assert.equal(secretsMatch('abc', 'abc-123-secret'), false, 'length mismatch');
});

test('secretsMatch rejects missing, non-string and empty configured secrets', () => {
    assert.equal(secretsMatch(undefined, 'expected'), false);
    assert.equal(secretsMatch(['expected'], 'expected'), false);
    assert.equal(secretsMatch('', ''), false, 'an unconfigured secret never matches');
    assert.equal(secretsMatch('anything', ''), false);
});

test('the reminder endpoint rejects a secret supplied only in the query string', async () => {
    const original = env.reminderCronSecret;
    env.reminderCronSecret = 'reminder-secret-value';
    try {
        await assert.rejects(
            () => runScheduledReminders({ headers: {}, query: { secret: 'reminder-secret-value' } }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 401
        );
    } finally {
        env.reminderCronSecret = original;
    }
});

test('the reminder endpoint rejects a wrong header secret', async () => {
    const original = env.reminderCronSecret;
    env.reminderCronSecret = 'reminder-secret-value';
    try {
        await assert.rejects(
            () => runScheduledReminders({ headers: { 'x-cron-secret': 'wrong-value-here!' }, query: {} }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 401
        );
    } finally {
        env.reminderCronSecret = original;
    }
});

test('the product sync endpoint reports an unconfigured SerpApi key as a non-2xx failure', async () => {
    const originalSecret = env.productSyncSecret;
    const originalKey = env.serpApi.apiKey;
    env.productSyncSecret = 'sync-secret-value-123';
    env.serpApi.apiKey = '';
    try {
        await assert.rejects(
            () => runProductSync({ headers: { 'x-product-sync-secret': 'sync-secret-value-123' } }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'SERPAPI_NOT_CONFIGURED'
        );
    } finally {
        env.productSyncSecret = originalSecret;
        env.serpApi.apiKey = originalKey;
    }
});

test('the product sync endpoint still refuses a wrong secret before doing anything', async () => {
    const originalSecret = env.productSyncSecret;
    env.productSyncSecret = 'sync-secret-value-123';
    try {
        await assert.rejects(
            () => runProductSync({ headers: { 'x-product-sync-secret': 'nope' } }, fakeRes()),
            (err) => err instanceof AppError && err.statusCode === 401
        );
    } finally {
        env.productSyncSecret = originalSecret;
    }
});