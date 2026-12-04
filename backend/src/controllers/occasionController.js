import { getDb } from '../config/firebaseAdmin.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function getOccasions(req, res) {
  const db = getDb();
  const snap = await db
    .collection('occasions')
    .where('userId', '==', req.user.uid)
    .get();

  const occasions = snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => String(a.occasionDate || '').localeCompare(String(b.occasionDate || '')));
  return sendSuccess(res, occasions);
}

export async function createOccasion(req, res) {
  const db = getDb();
  const now = new Date().toISOString();
  const payload = {
    userId: req.user.uid,
    ...req.validatedBody,
    lastRemindedOn: null,
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection('occasions').add(payload);
  return sendSuccess(res, { id: ref.id, ...payload }, 201);
}

export async function updateOccasion(req, res) {
  const db = getDb();
  const ref = db.collection('occasions').doc(req.params.id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Occasion not found.');
  }
  if (snap.data().userId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to edit this occasion.');
  }

  await ref.update({
    ...req.validatedBody,
    updatedAt: new Date().toISOString(),
  });

  const updated = await ref.get();
  return sendSuccess(res, { id: updated.id, ...updated.data() });
}

export async function deleteOccasion(req, res) {
  const db = getDb();
  const ref = db.collection('occasions').doc(req.params.id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Occasion not found.');
  }
  if (snap.data().userId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to delete this occasion.');
  }

  await ref.delete();
  return sendSuccess(res, { deletedId: req.params.id });
}

