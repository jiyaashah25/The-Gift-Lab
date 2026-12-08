// Usage (from backend/):
//   node src/scripts/storeCoverage.js              # report on stores already in SHOPIFY_STORES
//   node src/scripts/storeCoverage.js --candidates # also probe the candidate stores below
//   node src/scripts/storeCoverage.js --samples "Gaming"  # list sample products for one interest
//
// Prints per-store status and how many gift-ready products each interest has live.
// Interests with fewer than 4 live products are the ones that fall back to the curated list.
import { SHOPIFY_STORES, mapShopifyProductToGift } from '../services/products/shopifyStorefrontAdapter.js';

// Unverified guesses. A store only counts if its public /products.json responds.
const CANDIDATES = [
    { merchant: 'Nestasia', baseUrl: 'https://www.nestasia.com', fallbackInterests: ['Home Decor'], fallbackCategory: 'Home Decor' },
    { merchant: 'The Wishing Chair', baseUrl: 'https://thewishingchair.in', fallbackInterests: ['Home Decor'], fallbackCategory: 'Home Decor' },
    { merchant: 'Zouk', baseUrl: 'https://zouk.co.in', fallbackInterests: ['Fashion and Accessories'], fallbackCategory: 'Fashion & Accessories' },
    { merchant: 'Redwolf', baseUrl: 'https://www.redwolf.in', fallbackInterests: ['Anime and Pop Culture'], fallbackCategory: 'Anime & Pop Culture' },
].map((c) => ({
    feedPath: '/products.json?limit=100',
    defaultPersonalityTags: [],
    defaultOccasionTags: ['Birthday', 'Festivals', 'Other'],
    defaultRelationshipTags: ['Friend', 'Best Friend'],
    ...c,
}));

const withCandidates = process.argv.includes('--candidates');
const stores = withCandidates ? [...SHOPIFY_STORES, ...CANDIDATES] : SHOPIFY_STORES;
const isCandidate = (s) => CANDIDATES.includes(s);

async function probe(store) {
    try {
        const res = await fetch(`${store.baseUrl}${store.feedPath}`, {
            headers: { Accept: 'application/json', 'User-Agent': 'TheGiftLab/1.0 (+https://thegiftlab.app)' },
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return { store, ok: false, reason: `HTTP ${res.status}` };
        const data = await res.json();
        const raw = Array.isArray(data?.products) ? data.products : [];
        const mapped = raw.map((p) => mapShopifyProductToGift(p, store)).filter(Boolean);
        return { store, ok: true, raw: raw.length, mapped };
    } catch (err) {
        return { store, ok: false, reason: err.message };
    }
}

const results = await Promise.all(stores.map(probe));

console.log('\nSTORES');
for (const r of results) {
    const tag = isCandidate(r.store) ? ' (candidate)' : '';
    console.log(
        r.ok
            ? `  OK   ${r.store.merchant}${tag}: ${r.mapped.length} usable of ${r.raw} fetched`
            : `  FAIL ${r.store.merchant}${tag}: ${r.reason}`
    );
}

const perInterest = new Map();
for (const r of results.filter((x) => x.ok)) {
    for (const p of r.mapped) {
        for (const i of p.interests) perInterest.set(i, (perInterest.get(i) || 0) + 1);
    }
}

console.log('\nLIVE PRODUCTS PER INTEREST (fewest first; under 4 means curated fallback)');
[...perInterest.entries()]
    .sort((a, b) => a[1] - b[1])
    .forEach(([interest, n]) => console.log(`  ${String(n).padStart(4)}  ${interest}${n < 4 ? '   <-- thin' : ''}`));

const samplesIdx = process.argv.indexOf('--samples');
if (samplesIdx !== -1) {
    const wanted = String(process.argv[samplesIdx + 1] || '').trim().toLowerCase();
    if (!wanted) {
        console.log('\nUsage: --samples "<interest>", e.g. --samples "Fitness and Sports"');
    } else {
        const byStore = new Map();
        for (const r of results.filter((x) => x.ok)) {
            const hits = r.mapped.filter((p) => p.interests.some((i) => i.toLowerCase() === wanted));
            if (hits.length) byStore.set(r.store.merchant, hits);
        }
        console.log(`\nSAMPLES FOR "${process.argv[samplesIdx + 1]}" (up to 12 per store, cheapest first)`);
        if (byStore.size === 0) console.log('  no live products');
        for (const [merchant, hits] of byStore) {
            console.log(`\n  ${merchant} (${hits.length} products)`);
            hits
                .sort((a, b) => a.price - b.price)
                .slice(0, 12)
                .forEach((p) => console.log(`    Rs ${String(p.price).padStart(6)}  ${p.title.slice(0, 80)}`));
        }
    }
}