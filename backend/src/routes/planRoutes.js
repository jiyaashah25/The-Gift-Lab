import { Router } from 'express';
import {
  createPlan,
  deletePlan,
  getPlanById,
  getPlans,
  joinPlanByInviteCode,
  updatePlan,
} from '../controllers/planController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { planCreateSchema, planUpdateSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(getPlans));
router.post('/', validateBody(planCreateSchema), asyncHandler(createPlan));
router.post('/join/:inviteCode', asyncHandler(joinPlanByInviteCode));
router.get('/:id', asyncHandler(getPlanById));
router.put('/:id', validateBody(planUpdateSchema), asyncHandler(updatePlan));
router.delete('/:id', asyncHandler(deletePlan));

export default router;

