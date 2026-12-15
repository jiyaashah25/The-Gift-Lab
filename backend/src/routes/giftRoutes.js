import { Router } from 'express';
import {
  generateGiftNoteHandler,
  getSearchHistory,
  getSearchHistoryById,
  recommendGifts,
} from '../controllers/giftController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { recommendLimiter } from '../middleware/userRateLimit.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { recommendRequestSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.post('/recommend', recommendLimiter, validateBody(recommendRequestSchema), asyncHandler(recommendGifts));
router.post('/gift-note', recommendLimiter, asyncHandler(generateGiftNoteHandler));
router.get('/search-history', asyncHandler(getSearchHistory));
router.get('/search-history/:id', asyncHandler(getSearchHistoryById));

export default router;