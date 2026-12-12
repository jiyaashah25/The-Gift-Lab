// Feedback events record what a user did with a recommendation: opened, saved or dismissed.
// Only the action, the product's rank and score, and the score breakdown are stored.
// Free text, quiz answers and personal details are never copied into a feedback record.

export const FEEDBACK_ACTIONS = Object.freeze(['opened', 'saved', 'dismissed']);
export const MAX_BREAKDOWN_KEYS = 12;

export function buildFeedbackRecord(input, uid, nowIso = new Date().toISOString()) {
    const breakdown = input.scoreBreakdown && typeof input.scoreBreakdown === 'object'
        ? Object.fromEntries(
            Object.entries(input.scoreBreakdown)
                .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
                .slice(0, MAX_BREAKDOWN_KEYS)
        )
        : null;

    return {
        userId: uid,
        searchId: input.searchId,
        productId: input.productId,
        action: input.action,
        rank: input.rank,
        matchScore: typeof input.matchScore === 'number' ? input.matchScore : null,
        scoreBreakdown: breakdown,
        createdAt: nowIso,
    };
}

// Descriptive comparison only: it reports how each score component differs between
// products a user saved and products they dismissed. It does not change any weight.
export function analyzeFeedback(events, { minSamples = 20 } = {}) {
    const saved = events.filter((e) => e.action === 'saved' && e.scoreBreakdown);
    const dismissed = events.filter((e) => e.action === 'dismissed' && e.scoreBreakdown);

    const components = new Set();
    for (const e of [...saved, ...dismissed]) {
        Object.keys(e.scoreBreakdown).forEach((key) => components.add(key));
    }

    const mean = (rows, key) => {
        const values = rows.map((r) => r.scoreBreakdown[key]).filter((v) => typeof v === 'number');
        return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };

    const rows = [...components].sort().map((key) => {
        const savedMean = mean(saved, key);
        const dismissedMean = mean(dismissed, key);
        const enoughData = saved.length >= minSamples && dismissed.length >= minSamples;
        return {
            component: key,
            savedMean: savedMean === null ? null : Number(savedMean.toFixed(1)),
            dismissedMean: dismissedMean === null ? null : Number(dismissedMean.toFixed(1)),
            difference:
                savedMean === null || dismissedMean === null
                    ? null
                    : Number((savedMean - dismissedMean).toFixed(1)),
            enoughData,
        };
    });

    return {
        savedCount: saved.length,
        dismissedCount: dismissed.length,
        minSamples,
        sufficient: saved.length >= minSamples && dismissed.length >= minSamples,
        components: rows,
    };
}