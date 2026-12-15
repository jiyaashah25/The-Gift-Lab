// Offline recommendation evaluation. No network, no Gemini, no Firebase.
// Runs the real ranking pipeline (rankRecommendationsWithFallback) against the
// curated catalogue for each profile in profiles.json, then checks:
//   - hard invariants that must hold for every profile (failures = bugs)
//   - coverage metrics (reported, and checked against floors in the test file)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CURATED_CATALOGUE } from '../../src/services/products/curatedCatalogueData.js';
import { rankRecommendationsWithFallback, FALLBACK_GROUP_LABEL } from '../../src/services/matching/matchingEngine.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PROFILES = JSON.parse(readFileSync(path.join(here, 'profiles.json'), 'utf8'));

const NO_AI = { keywords: [] };

export function runProfile(profile) {
    const { prefs } = profile;
    let out;
    let error = null;
    try {
        out = rankRecommendationsWithFallback(CURATED_CATALOGUE, prefs, NO_AI, 6);
    } catch (err) {
        error = err;
    }
    if (error) {
        return { id: profile.id, error: error.message, results: [], groups: [], violations: ['threw: ' + error.message] };
    }

    const results = out.recommendations ?? [];
    const groups = out.groupedRecommendations ?? [];
    const violations = [];

    // Hard invariant 1: budget ceiling. Items with a known price must not exceed maxBudget.
    for (const item of results) {
        if (typeof item.price === 'number' && item.price > prefs.maxBudget) {
            violations.push(`over budget: ${item.title} at ${item.price} > ${prefs.maxBudget}`);
        }
    }

    // Hard invariant 2: no duplicate products in the flat result list.
    const ids = results.map((r) => r.id);
    if (new Set(ids).size !== ids.length) violations.push('duplicate product ids in results');

    // Hard invariant 3: every group corresponds to an interest the user selected.
    for (const g of groups) {
        if (g.interest === FALLBACK_GROUP_LABEL) continue; // labelled fallback, allowed by design
        if (!prefs.interests.includes(g.interest)) {
            violations.push(`group for unselected interest: ${g.interest}`);
        }
    }

    // Hard invariant 4: every result links to a valid https product page.
    for (const item of results) {
        if (typeof item.productUrl !== 'string' || !item.productUrl.startsWith('https://')) {
            violations.push(`bad product link on ${item.title}`);
        }
    }

    // Hard invariant 6: fallback results must be adjacent to a selected interest; strict results must match one.
    const isFallback = groups.some((g) => g.interest === FALLBACK_GROUP_LABEL);
    if (isFallback) {
        for (const item of results) {
            if (!item.fallbackMatch) violations.push(`fallback item without adjacent interest: ${item.title}`);
        }
    } else {
        for (const item of results) {
            // Trusted romantic picks (romantic mode) and broad-suggestion profiles are designed exceptions.
            const trustedRomantic = item.scoreBreakdown?.interest === 35;
            if (trustedRomantic || prefs.allowBroaderSuggestions) continue;
            if (!item.matchedInterests || item.matchedInterests.length === 0) {
                violations.push(`strict result with no selected interest match: ${item.title}`);
            }
        }
    }

    // Hard invariant 5: each group respects the per-interest cap.
    for (const g of groups) {
        if ((g.items?.length ?? 0) > 6) violations.push(`group ${g.interest} exceeds 6 items`);
    }

    return {
        id: profile.id,
        error: null,
        results,
        groups,
        fallbackUsed: Boolean(out.fallbackUsed),
        violations,
    };
}

export function evaluateAll(profiles = PROFILES) {
    const runs = profiles.map((p) => ({ profile: p, ...runProfile(p) }));
    const n = runs.length;
    const withResults = runs.filter((r) => r.results.length > 0).length;
    const withinBudget = runs.filter((r) => !r.violations.some((v) => v.startsWith('over budget'))).length;

    const interestSlots = runs.reduce((acc, r) => acc + r.profile.prefs.interests.length, 0);
    const interestsCovered = runs.reduce((acc, r) => {
        const covered = new Set(r.groups.filter((g) => (g.items?.length ?? 0) > 0).map((g) => g.interest));
        return acc + r.profile.prefs.interests.filter((i) => covered.has(i)).length;
    }, 0);

    const metrics = {
        profiles: n,
        profilesWithResults: withResults,
        resultCoverage: withResults / n,
        budgetCompliance: withinBudget / n,
        interestCoverage: interestSlots ? interestsCovered / interestSlots : 0,
        fallbackRate: runs.filter((r) => r.fallbackUsed).length / n,
        profilesWithViolations: runs.filter((r) => r.violations.length > 0).length,
    };
    return { runs, metrics };
}

export function formatReport({ runs, metrics }) {
    const lines = [];
    lines.push('Recommendation evaluation');
    lines.push('-'.repeat(96));
    lines.push(
        'profile'.padEnd(36) + 'results'.padStart(8) + '  groups'.padEnd(10) + 'fallback'.padEnd(10) + 'status'
    );
    for (const r of runs) {
        const status = r.error ? 'ERROR' : r.violations.length ? `FAIL(${r.violations.length})` : 'ok';
        lines.push(
            r.profile.id.slice(0, 35).padEnd(36) +
            String(r.results.length).padStart(8) +
            String(r.groups.length).padStart(8) +
            '  ' +
            String(r.fallbackUsed ? 'yes' : 'no').padEnd(8) +
            status
        );
    }
    lines.push('-'.repeat(96));
    const pct = (x) => (x * 100).toFixed(1) + '%';
    lines.push(`result coverage      ${pct(metrics.resultCoverage)}  (${metrics.profilesWithResults}/${metrics.profiles} profiles return results)`);
    lines.push(`budget compliance    ${pct(metrics.budgetCompliance)}`);
    lines.push(`interest coverage    ${pct(metrics.interestCoverage)}  (selected interests with at least one item)`);
    lines.push(`fallback rate        ${pct(metrics.fallbackRate)}`);
    lines.push(`profiles w/ failures ${metrics.profilesWithViolations}`);
    for (const r of runs) {
        for (const v of r.violations) lines.push(`  ! ${r.profile.id}: ${v}`);
    }
    return lines.join('\n');
}

// Allow `node tests/eval/evalRunner.js` to print the report.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    const result = evaluateAll();
    console.log(formatReport(result));
}