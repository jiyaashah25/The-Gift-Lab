import { Router } from 'express';
import { deleteMyFeedback, recordFeedback } from '../controllers/feedbackController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { feedbackSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.post('/', validateBody(feedbackSchema), asyncHandler(recordFeedback));
router.delete('/me', asyncHandler(deleteMyFeedback));

export default router;