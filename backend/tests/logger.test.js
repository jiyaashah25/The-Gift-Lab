import test from 'node:test';
import assert from 'node:assert/strict';
import { logger } from '../src/utils/logger.js';

// Capture console output for one call, restoring the originals afterwards.
function capture(fn) {
    const saved = { log: console.log, info: console.info, warn: console.warn, error: console.error };
    const calls = [];
    console.log = (...a) => calls.push(['log', a]);
    console.info = (...a) => calls.push(['info', a]);
    console.warn = (...a) => calls.push(['warn', a]);
    console.error = (...a) => calls.push(['error', a]);
    try {
        fn();
    } finally {
        Object.assign(console, saved);
    }
    return calls;
}

test('logger routes each level to the matching console method', () => {
    const prev = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = 'debug';
    try {
        const calls = capture(() => {
            logger.debug('d');
            logger.info('i');
            logger.warn('w');
            logger.error('e');
        });
        assert.deepEqual(calls.map(([m]) => m), ['log', 'info', 'warn', 'error']);
    } finally {
        if (prev === undefined) delete process.env.LOG_LEVEL;
        else process.env.LOG_LEVEL = prev;
    }
});

test('LOG_LEVEL=error suppresses lower-severity messages', () => {
    const prev = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = 'error';
    try {
        const calls = capture(() => {
            logger.info('hidden');
            logger.warn('hidden');
            logger.error('shown');
        });
        assert.deepEqual(calls, [['error', ['shown']]]);
    } finally {
        if (prev === undefined) delete process.env.LOG_LEVEL;
        else process.env.LOG_LEVEL = prev;
    }
});

test('logger honours console replacements made after import', () => {
    const prev = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = 'error';
    const original = console.error;
    let seen = 0;
    console.error = () => { seen += 1; };
    try {
        logger.error('x');
        assert.equal(seen, 1);
    } finally {
        console.error = original;
        if (prev === undefined) delete process.env.LOG_LEVEL;
        else process.env.LOG_LEVEL = prev;
    }
});