import { Router } from 'express';
import { sendAuthenticatedTestEmail } from '../controllers/emailController.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/authMiddleware.js';
import { testEmailLimiter } from '../middleware/userRateLimit.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.post('/test', requireVerifiedEmail, testEmailLimiter, asyncHandler(sendAuthenticatedTestEmail));

export default router;