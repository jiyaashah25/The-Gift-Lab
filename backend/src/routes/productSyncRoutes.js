import { Router } from 'express';
import { getProductSyncStatus, runProductSync } from '../controllers/productSyncController.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

// Protected by PRODUCT_SYNC_SECRET (x-product-sync-secret header). No unauthenticated access.
router.post('/run', asyncHandler(runProductSync));
router.get('/status', asyncHandler(getProductSyncStatus));

export default router;