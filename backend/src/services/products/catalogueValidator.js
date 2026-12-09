import { getProductDeduplicationKeys, isValidMerchantUrl } from './productNormalizer.js';

export const CATALOGUE_TARGET_COUNT = 500;

export const CATALOGUE_CATEGORY_TARGETS = Object.freeze({
  'Technology and Gadgets': 40,
  Gaming: 25,
  'Movies and Entertainment': 18,
  'Anime and Pop Culture': 18,
  'Cars and Automobiles': 12,
  'Fashion and Accessories': 32,
  'Beauty and Skincare': 20,
  Makeup: 15,
  Jewellery: 25,
  'Luxury and Lifestyle': 18,
  'Books and Literature': 26,
  'Art and Creativity': 22,
  'Music and Instruments': 22,
  Photography: 20,
  Stationery: 18,
  'DIY and Crafts': 16,
  'Personalised Gifts': 20,
  'Fitness and Sports': 20,
  'Travel and Adventure': 18,
  'Food and Cooking': 16,
  'Coffee and Tea': 16,
  'Home Decor': 18,
  'Gardening and Nature': 12,
  Pets: 12,
  'Experiences and Activities': 21,
});

const VALID_PRICE_STATUSES = new Set(['verified', 'indicative']);
const VALID_PRIMARY_CATEGORIES = new Set(Object.keys(CATALOGUE_CATEGORY_TARGETS));

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidImageUrl(value) {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  const imageUrl = value.trim();
  if (!imageUrl) return true;
  if (imageUrl.startsWith('/assets/')) return false;
  try {
    const url = new URL(imageUrl);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function isValidDate(value) {
  return isNonEmptyString(value) && !Number.isNaN(Date.parse(value));
}

export function validateCatalogueProducts(products) {
  const errors = [];
  const warnings = [];
  const seenKeys = new Map();
  const categoryCounts = Object.fromEntries(
    Object.keys(CATALOGUE_CATEGORY_TARGETS).map((category) => [category, 0])
  );
  const verifiedCategoryCounts = { ...categoryCounts };
  let verifiedPriceCount = 0;
  let validVerifiedProductCount = 0;
  let indicativePriceCount = 0;

  if (!Array.isArray(products)) {
    return {
      valid: false,
      errors: [{ index: null, id: null, field: 'products', message: 'Catalogue must be an array.' }],
      warnings,
      summary: {
        totalRecords: 0,
        verifiedPriceCount: 0,
        validVerifiedProductCount: 0,
        indicativePriceCount: 0,
        targetCount: CATALOGUE_TARGET_COUNT,
        targetShortfall: CATALOGUE_TARGET_COUNT,
        recordShortfall: CATALOGUE_TARGET_COUNT,
        categoryCounts,
        verifiedCategoryCounts,
      },
    };
  }

  products.forEach((product, index) => {
    const id = isNonEmptyString(product?.id) ? product.id.trim() : null;
    let recordHasErrors = false;
    let primaryCategory = null;
    const addError = (field, message) => {
      recordHasErrors = true;
      errors.push({ index, id, field, message });
    };

    if (!product || typeof product !== 'object' || Array.isArray(product)) {
      addError('product', 'Product record must be an object.');
      return;
    }

    if (!id) addError('id', 'A stable, non-empty product ID is required.');
    if (!isNonEmptyString(product.title)) addError('title', 'A non-empty product title is required.');
    if (!isNonEmptyString(product.description)) {
      addError('description', 'A product-specific description is required.');
    }
    if (!isNonEmptyString(product.category)) addError('category', 'A product category is required.');

    if (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price <= 0) {
      addError('price', 'A positive, finite product price is required.');
    }
    if (!isNonEmptyString(product.currency) || !/^[A-Z]{3}$/.test(product.currency.trim())) {
      addError('currency', 'A three-letter currency code is required.');
    }
    if (!isNonEmptyString(product.priceStatus) || !VALID_PRICE_STATUSES.has(product.priceStatus)) {
      addError('priceStatus', 'Price status must be explicitly "verified" or "indicative".');
    } else if (product.priceStatus === 'verified') {
      verifiedPriceCount += 1;
      if (!isValidDate(product.lastVerifiedAt)) {
        addError('lastVerifiedAt', 'Verified prices require a valid last-verified date.');
      }
    } else {
      indicativePriceCount += 1;
      warnings.push({
        index,
        id,
        field: 'priceStatus',
        message: 'Indicative price retained as indicative; it is not counted as a verified price.',
      });
    }

    if (!isNonEmptyString(product.productUrl) || !isValidMerchantUrl(product.productUrl)) {
      addError('productUrl', 'A valid HTTPS product-detail URL on a supported merchant is required.');
    }
    if (!isValidImageUrl(product.imageUrl)) {
      addError('imageUrl', 'Image must be an HTTPS product image; generic local assets are not product images.');
    } else if (!isNonEmptyString(product.imageUrl)) {
      warnings.push({
        index,
        id,
        field: 'imageUrl',
        message: 'No product image is available; no placeholder will be added to the catalogue record.',
      });
    }

    primaryCategory = Array.isArray(product.interests) ? product.interests[0] : null;
    if (!isNonEmptyString(primaryCategory) || !VALID_PRIMARY_CATEGORIES.has(primaryCategory)) {
      addError(
        'interests',
        'The first interest must be one of the approved primary catalogue categories.'
      );
    } else {
      categoryCounts[primaryCategory] += 1;
    }

    for (const key of getProductDeduplicationKeys(product)) {
      const previousIndex = seenKeys.get(key);
      if (previousIndex !== undefined) {
        addError('identity', `Duplicate product identity also appears at record ${previousIndex}.`);
        break;
      }
      seenKeys.set(key, index);
    }

    if (product.priceStatus === 'verified' && !recordHasErrors) {
      validVerifiedProductCount += 1;
      if (primaryCategory) verifiedCategoryCounts[primaryCategory] += 1;
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      totalRecords: products.length,
      uniqueRecords: Math.max(0, products.length - errors.filter((error) => error.field === 'identity').length),
      verifiedPriceCount,
      validVerifiedProductCount,
      indicativePriceCount,
      targetCount: CATALOGUE_TARGET_COUNT,
      targetShortfall: Math.max(0, CATALOGUE_TARGET_COUNT - validVerifiedProductCount),
      recordShortfall: Math.max(0, CATALOGUE_TARGET_COUNT - products.length),
      targetMet: validVerifiedProductCount >= CATALOGUE_TARGET_COUNT && errors.length === 0,
      categoryCounts,
      verifiedCategoryCounts,
    },
  };
}
