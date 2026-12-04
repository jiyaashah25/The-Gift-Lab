import { getDb } from '../config/firebaseAdmin.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function createGiftCard(req, res) {
  const db = getDb();
  const now = new Date().toISOString();
  const payload = {
    ...req.validatedBody,
    userId: req.user.uid,
    disclaimer: 'Personal digital greeting card created with The Gift Lab (non-monetary; not a merchant voucher).',
    createdAt: now,
  };

  const ref = await db.collection('giftCards').add(payload);
  return sendSuccess(res, { id: ref.id, ...payload }, 201);
}

export async function getGiftCardById(req, res) {
  const db = getDb();
  const snap = await db.collection('giftCards').doc(req.params.id).get();
  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Gift card not found.');
  }
  const { userId: _hiddenOwnerId, ...publicCardData } = snap.data();
  return sendSuccess(res, { id: snap.id, ...publicCardData });
}

export async function getMyGiftCards(req, res) {
  const db = getDb();
  const snap = await db
    .collection('giftCards')
    .where('userId', '==', req.user.uid)
    .get();

  const cards = snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 20);
  return sendSuccess(res, cards);
}

