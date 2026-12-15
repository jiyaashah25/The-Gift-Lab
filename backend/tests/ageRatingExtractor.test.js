import test from 'node:test';
import assert from 'node:assert/strict';
import { extractMinAge, withInferredMinAge } from '../src/services/products/ageRatingExtractor.js';

test('reads explicit "ages N+" ratings', () => {
    assert.equal(extractMinAge('Monopoly Board Game. Ages 8+'), 8);
    assert.equal(extractMinAge('Age 14+ strategy game'), 14);
});

test('reads the lower bound of an age range', () => {
    assert.equal(extractMinAge('Building set for ages 6-8'), 6);
    assert.equal(extractMinAge('Ages 6 to 8 years'), 6);
});

test('reads "N years and up" and "N+ years" phrasing', () => {
    assert.equal(extractMinAge('Suitable for 8 years and up'), 8);
    assert.equal(extractMinAge('Recommended 3+ years'), 3);
    assert.equal(extractMinAge('For children 5 years+'), 5);
});

test('does not mistake player counts, sizes or warranties for ages', () => {
    assert.equal(extractMinAge('Board game for 2+ players'), null);
    assert.equal(extractMinAge('10000mAh power bank with 2 years warranty'), null);
    assert.equal(extractMinAge('Sketch pad 200 gsm A4'), null);
    assert.equal(extractMinAge('Fits 16K sensor, 4-10 players'), null);
});

test('returns null for missing, empty or implausible values', () => {
    assert.equal(extractMinAge(undefined), null);
    assert.equal(extractMinAge(''), null);
    assert.equal(extractMinAge('Ages 99+'), null);
});

test('withInferredMinAge keeps a verified minAge and fills a missing one from text', () => {
    const verified = { title: 'Game ages 8+', description: '', minAge: 10 };
    assert.equal(withInferredMinAge(verified).minAge, 10);
    const inferred = withInferredMinAge({ title: 'Puzzle', description: 'Ages 4+ jigsaw', minAge: null });
    assert.equal(inferred.minAge, 4);
    const unknown = withInferredMinAge({ title: 'Plush toy', description: 'soft', minAge: null });
    assert.equal(unknown.minAge, null);
});