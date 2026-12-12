import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFeedbackRecord, analyzeFeedback, MAX_BREAKDOWN_KEYS } from '../src/services/feedback/feedbackService.js';
import { feedbackSchema } from '../src/models/schemas.js';

const VALID = {
    searchId: 'search-1',
    productId: 'curated-omgs-jabalpur-travel-photobook',
    action: 'saved',
    rank: 2,
    matchScore: 81,
    scoreBreakdown: { interest: 90, relationship: 70, occasion: 60, budget: 80 },
};

test('a valid feedback body is accepted', () => {
    assert.equal(feedbackSchema.safeParse(VALID).success, true);
});

test('unknown actions, out-of-range ranks and bad scores are rejected', () => {
    assert.equal(feedbackSchema.safeParse({ ...VALID, action: 'liked' }).success, false);
    assert.equal(feedbackSchema.safeParse({ ...VALID, rank: 0 }).success, false);
    assert.equal(feedbackSchema.safeParse({ ...VALID, matchScore: 150 }).success, false);
});

test('a score breakdown with too many components is rejected', () => {
    const many = Object.fromEntries(Array.from({ length: MAX_BREAKDOWN_KEYS + 1 }, (_, i) => [`c${i}`, 10]));
    assert.equal(feedbackSchema.safeParse({ ...VALID, scoreBreakdown: many }).success, false);
});

test('the stored record keeps only the agreed fields', () => {
    const record = buildFeedbackRecord(
        { ...VALID, notes: 'my partner loves this', quizAnswers: { relationship: 'Wife' } },
        'user-1',
        '2026-12-12T10:00:00.000Z'
    );
    assert.deepEqual(Object.keys(record).sort(), [
        'action', 'createdAt', 'matchScore', 'productId', 'rank', 'scoreBreakdown', 'searchId', 'userId',
    ].sort());
    assert.equal(record.userId, 'user-1');
    assert.ok(!JSON.stringify(record).includes('partner loves'), 'free text must never be stored');
});

test('a breakdown with non-numeric values keeps only the numeric ones', () => {
    const record = buildFeedbackRecord(
        { ...VALID, scoreBreakdown: { interest: 90, note: 'x', nested: { a: 1 } } },
        'user-1'
    );
    assert.deepEqual(record.scoreBreakdown, { interest: 90 });
});

test('a missing match score or breakdown is stored as null, not invented', () => {
    const record = buildFeedbackRecord({ searchId: 's', productId: 'p', action: 'opened', rank: 1 }, 'user-1');
    assert.equal(record.matchScore, null);
    assert.equal(record.scoreBreakdown, null);
});

test('analysis reports the difference between saved and dismissed components', () => {
    const events = [
        ...Array.from({ length: 20 }, () => ({ action: 'saved', scoreBreakdown: { interest: 90, budget: 60 } })),
        ...Array.from({ length: 20 }, () => ({ action: 'dismissed', scoreBreakdown: { interest: 50, budget: 60 } })),
    ];
    const report = analyzeFeedback(events);
    assert.equal(report.sufficient, true);
    const interest = report.components.find((c) => c.component === 'interest');
    assert.equal(interest.difference, 40);
    const budget = report.components.find((c) => c.component === 'budget');
    assert.equal(budget.difference, 0);
});

test('analysis refuses to call anything significant with too little data', () => {
    const events = [
        { action: 'saved', scoreBreakdown: { interest: 90 } },
        { action: 'dismissed', scoreBreakdown: { interest: 10 } },
    ];
    const report = analyzeFeedback(events);
    assert.equal(report.sufficient, false);
    assert.equal(report.components[0].enoughData, false);
});

test('opened events do not count as saved or dismissed', () => {
    const events = Array.from({ length: 30 }, () => ({ action: 'opened', scoreBreakdown: { interest: 99 } }));
    const report = analyzeFeedback(events);
    assert.equal(report.savedCount, 0);
    assert.equal(report.dismissedCount, 0);
});