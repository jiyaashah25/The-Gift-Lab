import { getDb } from '../config/firebaseAdmin.js';
import { buildFeedbackRecord } from '../services/feedback/feedbackService.js';
import { sendSuccess } from '../utils/apiResponse.js';

const COLLECTION = 'recommendationFeedback';

export async function recordFeedback(req, res) {
    const db = getDb();
    const record = buildFeedbackRecord(req.validatedBody, req.user.uid);
    const ref = await db.collection(COLLECTION).add(record);
    return sendSuccess(res, { id: ref.id }, 201);
}

// Removes every feedback event belonging to the signed-in user.
export async function deleteMyFeedback(req, res) {
    const db = getDb();
    const snap = await db.collection(COLLECTION).where('userId', '==', req.user.uid).get();
    let deleted = 0;
    for (const doc of snap.docs) {
        await doc.ref.delete();
        deleted += 1;
    }
    return sendSuccess(res, { deleted });
}