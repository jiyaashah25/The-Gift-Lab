import { Router } from 'express';
import { sendAuthenticatedTestEmail } from '../controllers/emailController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.post('/test', asyncHandler(sendAuthenticatedTestEmail));

export default router;
