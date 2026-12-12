// Prints an aggregate comparison of score components. Run from backend/: node src/scripts/analyzeFeedback.js
// Reads feedback events only; it prints no user identifiers.
import { getDb } from '../config/firebaseAdmin.js';
import { analyzeFeedback } from '../services/feedback/feedbackService.js';

const db = getDb();
const snap = await db.collection('recommendationFeedback').get();
const events = snap.docs.map((d) => d.data());
const report = analyzeFeedback(events);

console.log(`saved: ${report.savedCount}  dismissed: ${report.dismissedCount}  sufficient: ${report.sufficient}`);
console.log('component'.padEnd(28) + 'saved'.padStart(8) + 'dismissed'.padStart(11) + 'difference'.padStart(12));
for (const row of report.components) {
    console.log(
        row.component.padEnd(28) +
        String(row.savedMean ?? '-').padStart(8) +
        String(row.dismissedMean ?? '-').padStart(11) +
        String(row.difference ?? '-').padStart(12)
    );
}
process.exit(0);