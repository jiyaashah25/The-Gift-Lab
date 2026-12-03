import { Router } from 'express';
import {
  createGiftCard,
  getGiftCardById,
  getMyGiftCards,
} from '../controllers/giftCardController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { giftCardCreateSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.get('/:id', asyncHandler(getGiftCardById));
router.get('/', requireAuth, asyncHandler(getMyGiftCards));
router.post('/', requireAuth, validateBody(giftCardCreateSchema), asyncHandler(createGiftCard));

export default router;

