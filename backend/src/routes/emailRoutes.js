import { Router } from 'express';
import { sendAuthenticatedTestEmail } from '../controllers/emailController.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.post('/test', requireVerifiedEmail, asyncHandler(sendAuthenticatedTestEmail));

export default router;