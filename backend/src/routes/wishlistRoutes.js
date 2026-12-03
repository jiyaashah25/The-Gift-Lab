import { Router } from 'express';
import {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
} from '../controllers/wishlistController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { wishlistItemSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(getWishlist));
router.post('/', validateBody(wishlistItemSchema), asyncHandler(addToWishlist));
router.delete('/:id', asyncHandler(removeFromWishlist));

export default router;

