import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommendRequestSchema } from '../src/models/schemas.js';

const base = {
    ageGroup: 'adults',
    gender: 'Male',
    interests: ['Fitness and sports'],
    personality: ['Adventurous'],
    relationship: 'Friend',
    occasion: 'Birthday',
    minBudget: 0,
    maxBudget: 2000,
};

test('rejects an exact age outside its age group (kids with age 25)', () => {
    const r = recommendRequestSchema.safeParse({ ...base, ageGroup: 'kids', age: 25 });
    assert.equal(r.success, false);
    assert.ok(r.error.issues.some((i) => i.path.includes('age')));
});

test('accepts an exact age inside its group, including the teens bucket edges', () => {
    assert.equal(recommendRequestSchema.safeParse({ ...base, ageGroup: 'kids', age: 7 }).success, true);
    assert.equal(recommendRequestSchema.safeParse({ ...base, ageGroup: 'teens', age: 18 }).success, true);
    assert.equal(recommendRequestSchema.safeParse({ ...base, ageGroup: 'teens', age: 19 }).success, true);
});

test('group-only requests without an exact age remain valid', () => {
    assert.equal(recommendRequestSchema.safeParse({ ...base, ageGroup: 'kids' }).success, true);
});

test('romantic intent requires an exact age', () => {
    const r = recommendRequestSchema.safeParse({
        ...base,
        relationship: 'Boyfriend',
        romanticIntent: true,
    });
    assert.equal(r.success, false);
    assert.ok(r.error.issues.some((i) => i.path.includes('age')));
});

test('romantic intent with an exact age inside the group is accepted', () => {
    const r = recommendRequestSchema.safeParse({
        ...base,
        relationship: 'Boyfriend',
        romanticIntent: true,
        age: 26,
        ageGroup: 'young_adults',
    });
    assert.equal(r.success, true);
});