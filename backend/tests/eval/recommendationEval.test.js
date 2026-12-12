// Run with: npm run test:eval
// Hard invariants must hold for every profile. Coverage floors are set at the
// current baseline: raise them when quality improves, and investigate any drop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAll, runProfile, PROFILES } from './evalRunner.js';

const FLOORS = {
    resultCoverage: 0.85, // baseline 90.0%: share of profiles returning at least one result
    budgetCompliance: 1.0, // baseline 100%: must never be lower
    interestCoverage: 0.7, // baseline 73.5% (after gifting-intent tagging): share of selected interests with at least one item
    maxFallbackRate: 0.1, // baseline 6.7% (was 13.3% before tagging): fallback should not become the norm
};

const { runs, metrics } = evaluateAll(PROFILES);

test('evaluation set has 30 profiles with unique ids', () => {
    assert.equal(PROFILES.length, 30);
    assert.equal(new Set(PROFILES.map((p) => p.id)).size, PROFILES.length);
});

for (const run of runs) {
    test(`hard invariants hold: ${run.profile.id}`, () => {
        assert.equal(run.error, null, `pipeline threw: ${run.error}`);
        assert.deepEqual(run.violations, [], run.violations.join('\n'));
    });
}

test('stress profile with an impossible budget degrades cleanly instead of crashing', () => {
    const run = runProfile(PROFILES.find((p) => p.id.startsWith('P30')));
    assert.equal(run.error, null);
    assert.equal(run.results.length, 0);
});

test('coverage metrics stay at or above the baseline floors', () => {
    assert.ok(
        metrics.resultCoverage >= FLOORS.resultCoverage,
        `result coverage ${metrics.resultCoverage} fell below ${FLOORS.resultCoverage}`
    );
    assert.ok(
        metrics.budgetCompliance >= FLOORS.budgetCompliance,
        `budget compliance ${metrics.budgetCompliance} fell below ${FLOORS.budgetCompliance}`
    );
    assert.ok(
        metrics.interestCoverage >= FLOORS.interestCoverage,
        `interest coverage ${metrics.interestCoverage} fell below ${FLOORS.interestCoverage}`
    );
    assert.ok(
        metrics.fallbackRate <= FLOORS.maxFallbackRate,
        `fallback rate ${metrics.fallbackRate} rose above ${FLOORS.maxFallbackRate}`
    );
});