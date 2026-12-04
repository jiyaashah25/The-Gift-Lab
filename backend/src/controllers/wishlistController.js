import { getDb } from '../config/firebaseAdmin.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { isValidMerchantUrl, normalizeImageUrl } from '../services/products/productNormalizer.js';

export async function getWishlist(req, res) {
  const db = getDb();
  const snapshot = await db
    .collection('wishlists')
    .where('userId', '==', req.user.uid)
    .get();

  const items = snapshot.docs
    .map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  return sendSuccess(res, items);
}

export async function addToWishlist(req, res) {
  const item = req.validatedBody;
  if (!isValidMerchantUrl(item.productUrl)) {
    throw new AppError(400, 'INVALID_PRODUCT_URL', 'Wishlist items must reference a verified Amazon or Flipkart product URL.');
  }

  const db = getDb();
  // Prevent duplicates per user + productId
  const existing = await db
    .collection('wishlists')
    .where('userId', '==', req.user.uid)
    .where('productId', '==', item.productId)
    .limit(1)
    .get();

  if (!existing.empty) {
    const doc = existing.docs[0];
    return sendSuccess(res, { id: doc.id, ...doc.data() }, 200);
  }

  const { imageUrl, imageType } = normalizeImageUrl(item.imageUrl, item.imageType);

  const payload = {
    userId: req.user.uid,
    ...item,
    imageUrl,
    imageType,
    createdAt: new Date().toISOString(),
  };

  const docRef = await db.collection('wishlists').add(payload);
  return sendSuccess(res, { id: docRef.id, ...payload }, 201);
}

export async function removeFromWishlist(req, res) {
  const db = getDb();
  const docRef = db.collection('wishlists').doc(req.params.id);
  const snap = await docRef.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Wishlist item not found.');
  }
  if (snap.data().userId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to remove this wishlist item.');
  }

  await docRef.delete();
  return sendSuccess(res, { deletedId: req.params.id });
}

