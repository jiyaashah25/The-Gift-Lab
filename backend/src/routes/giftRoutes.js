import { Router } from 'express';
import { getSearchHistory, recommendGifts } from '../controllers/giftController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { recommendRequestSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.post('/recommend', validateBody(recommendRequestSchema), asyncHandler(recommendGifts));
router.get('/search-history', asyncHandler(getSearchHistory));

export default router;

