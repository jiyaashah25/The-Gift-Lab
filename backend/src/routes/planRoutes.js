import { Router } from 'express';
import {
  createPlanInvitation,
  createPlan,
  deletePlan,
  acceptPlanInvitation,
  declinePlanInvitation,
  getPlanById,
  getPlanInvitations,
  getPlans,
  previewPlanInvitation,
  updatePlan,
} from '../controllers/planController.js';
import { requireAuth, requireVerifiedEmail } from '../middleware/authMiddleware.js';
import { invitationLimiter } from '../middleware/userRateLimit.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  planCreateSchema,
  planInvitationSchema,
  planInvitationTokenSchema,
  planUpdateSchema,
} from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(getPlans));
router.post('/', validateBody(planCreateSchema), asyncHandler(createPlan));
router.post('/invitations/preview', requireVerifiedEmail, validateBody(planInvitationTokenSchema), asyncHandler(previewPlanInvitation));
router.post('/invitations/accept', requireVerifiedEmail, validateBody(planInvitationTokenSchema), asyncHandler(acceptPlanInvitation));
router.post('/invitations/decline', validateBody(planInvitationTokenSchema), asyncHandler(declinePlanInvitation));
router.get('/:id/invitations', asyncHandler(getPlanInvitations));
router.post('/:id/invitations', requireVerifiedEmail, invitationLimiter, validateBody(planInvitationSchema), asyncHandler(createPlanInvitation));
router.get('/:id', asyncHandler(getPlanById));
router.put('/:id', validateBody(planUpdateSchema), asyncHandler(updatePlan));
router.delete('/:id', asyncHandler(deletePlan));

export default router;