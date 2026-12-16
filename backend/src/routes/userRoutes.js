import { Router } from 'express';
import { deleteMyAccount, getMyProfile, updateMyProfile } from '../controllers/userController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { userProfileUpdateSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.get('/me', asyncHandler(getMyProfile));
router.put('/me', validateBody(userProfileUpdateSchema), asyncHandler(updateMyProfile));
router.delete('/me', asyncHandler(deleteMyAccount));

export default router;

