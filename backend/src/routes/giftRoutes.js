import { Router } from 'express';
import {
  clearSearchHistory,
  generateGiftNoteHandler,
  getSearchHistory,
  getSearchHistoryById,
  getSharedRecommendationById,
  recommendGifts,
  shareSearchHandler,
  unshareSearchHandler,
} from '../controllers/giftController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { recommendLimiter } from '../middleware/userRateLimit.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { recommendRequestSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.get('/shared/:id', asyncHandler(getSharedRecommendationById));

router.use(requireAuth);
router.post('/recommend', recommendLimiter, validateBody(recommendRequestSchema), asyncHandler(recommendGifts));
router.post('/gift-note', recommendLimiter, asyncHandler(generateGiftNoteHandler));
router.get('/search-history', asyncHandler(getSearchHistory));
router.delete('/search-history', asyncHandler(clearSearchHistory));
router.get('/search-history/:id', asyncHandler(getSearchHistoryById));
router.post('/search-history/:id/share', asyncHandler(shareSearchHandler));
router.delete('/search-history/:id/share', asyncHandler(unshareSearchHandler));

export default router;