import { Router } from 'express';
import {
  getUpcomingReminders,
  runScheduledReminders,
} from '../controllers/reminderController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.post('/dispatch', asyncHandler(runScheduledReminders));
router.get('/upcoming', requireAuth, asyncHandler(getUpcomingReminders));

export default router;

