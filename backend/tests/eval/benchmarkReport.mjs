// Benchmark report (report-only, not part of npm test).
// For each profile with expected picks: how many of the top 6 results are expected (precision),
// and how many expected picks appear in the top 6 (recall).
import { rankRecommendationsWithFallback } from '../../src/services/matching/matchingEngine.js';
import { CURATED_CATALOGUE } from '../../src/services/products/curatedCatalogueData.js';
import { PROFILES } from './evalRunner.js';
import { BENCHMARK_PICKS } from './benchmarkPicks.draft.js';

const rows = [];
for (const profile of PROFILES) {
    const expected = BENCHMARK_PICKS[profile.id];
    if (!expected) continue;
    const { recommendations } = rankRecommendationsWithFallback(CURATED_CATALOGUE, profile.prefs, { keywords: [] }, 6);
    const top = recommendations.slice(0, 6).map((r) => r.id);
    const hits = top.filter((id) => expected.includes(id)).length;
    const found = expected.filter((id) => top.includes(id)).length;
    rows.push({
        id: profile.id,
        precision: top.length ? hits / top.length : 0,
        recall: found / expected.length,
    });
}
for (const r of rows) console.log(`${r.id.padEnd(40)} precision ${(r.precision * 100).toFixed(0).padStart(3)}%  recall ${(r.recall * 100).toFixed(0).padStart(3)}%`);
const avg = (k) => (rows.reduce((s, r) => s + r[k], 0) / rows.length) * 100;
const noPicks = Object.keys(BENCHMARK_PICKS).filter((k) => !BENCHMARK_PICKS[k]).length;
console.log(`\nScored profiles: ${rows.length}  (no expected picks: ${noPicks})`);
console.log(`Mean precision@6: ${avg('precision').toFixed(1)}%   Mean recall: ${avg('recall').toFixed(1)}%`);