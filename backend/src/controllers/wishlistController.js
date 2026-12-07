import { getDb } from '../config/firebaseAdmin.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { isValidMerchantUrl, normalizeImageUrl } from '../services/products/productNormalizer.js';
import { CURATED_CATALOGUE } from '../services/products/curatedCatalogueData.js';

const CURATED_BY_ID = new Map(CURATED_CATALOGUE.map((item) => [item.id, item]));

function resolveWishlistMediaAndUrl(data) {
  const curated = CURATED_BY_ID.get(data.productId);
  if (curated) {
    return {
      imageUrl: curated.imageUrl,
      imageType: curated.imageType,
      productUrl: curated.productUrl,
    };
  }
  const { imageUrl, imageType } = normalizeImageUrl(data.imageUrl, data.imageType);
  return {
    imageUrl: imageType === 'category-illustration' ? '/assets/gifts/placeholder.svg' : imageUrl,
    imageType: imageType === 'category-illustration' ? 'placeholder' : imageType,
    productUrl: data.productUrl,
  };
}

export async function getWishlist(req, res) {
  const db = getDb();
  const snapshot = await db
    .collection('wishlists')
    .where('userId', '==', req.user.uid)
    .get();

  const backfillUpdates = [];
  const items = snapshot.docs
    .map((doc) => {
      const data = doc.data();
      const resolved = resolveWishlistMediaAndUrl(data);
      if (
        resolved.imageUrl !== data.imageUrl ||
        resolved.imageType !== data.imageType ||
        resolved.productUrl !== data.productUrl
      ) {
        backfillUpdates.push(doc.ref.update(resolved));
      }
      return {
        id: doc.id,
        ...data,
        ...resolved,
      };
    })
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  if (backfillUpdates.length > 0) {
    await Promise.allSettled(backfillUpdates);
  }

  return sendSuccess(res, items);
}

export async function addToWishlist(req, res) {
  const item = req.validatedBody;
  if (!isValidMerchantUrl(item.productUrl)) {
    throw new AppError(400, 'INVALID_PRODUCT_URL', 'Wishlist items must reference a verified supported marketplace product URL.');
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
    const data = doc.data();
    const resolved = resolveWishlistMediaAndUrl(data);
    return sendSuccess(res, { id: doc.id, ...data, ...resolved }, 200);
  }

  const resolved = resolveWishlistMediaAndUrl(item);

  const payload = {
    userId: req.user.uid,
    ...item,
    ...resolved,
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

