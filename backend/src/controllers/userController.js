import { getDb } from '../config/firebaseAdmin.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getMyProfile(req, res) {
  const db = getDb();
  const userRef = db.collection('users').doc(req.user.uid);
  const snap = await userRef.get();

  if (!snap.exists) {
    const newProfile = {
      uid: req.user.uid,
      name: req.user.name || req.user.email.split('@')[0] || 'Gift Explorer',
      email: req.user.email,
      bio: '',
      preferredCurrency: 'INR',
      notificationEmail: req.user.email,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await userRef.set(newProfile);
    return sendSuccess(res, newProfile);
  }

  return sendSuccess(res, { id: snap.id, ...snap.data() });
}

export async function updateMyProfile(req, res) {
  const db = getDb();
  const userRef = db.collection('users').doc(req.user.uid);
  const snap = await userRef.get();
  const now = new Date().toISOString();

  const { adultConsent, ...profileFields } = req.validatedBody;
  const updates = {
    ...profileFields,
    uid: req.user.uid,
    email: req.user.email,
    updatedAt: now,
  };

  if (adultConsent !== undefined) {
    updates.adultConsent = adultConsent
      ? { confirmed: true, confirmedAt: now, attestation: '18+' }
      : { confirmed: false, withdrawnAt: now };
  }

  if (!snap.exists) {
    updates.createdAt = now;
    updates.name = updates.name || req.user.name || req.user.email.split('@')[0] || 'Gift Explorer';
    updates.bio = updates.bio ?? '';
    updates.preferredCurrency = updates.preferredCurrency ?? 'INR';
  }

  await userRef.set(updates, { merge: true });
  const updated = await userRef.get();
  return sendSuccess(res, { id: updated.id, ...updated.data() });
}

export async function deleteMyAccount(req, res) {
  const db = getDb();
  const uid = req.user.uid;

  const collections = [
    { name: 'giftSearches', field: 'userId' },
    { name: 'wishlist', field: 'userId' },
    { name: 'occasions', field: 'userId' },
    { name: 'sharedPlans', field: 'ownerId' },
    { name: 'feedback', field: 'userId' },
  ];

  for (const col of collections) {
    const snap = await db.collection(col.name).where(col.field, '==', uid).get();
    if (!snap.empty) {
      const batch = db.batch();
      for (const doc of snap.docs) {
        batch.delete(doc.ref);
      }
      await batch.commit();
    }
  }

  await db.collection('users').doc(uid).delete();
  return sendSuccess(res, { deleted: true });
}