import { Router } from 'express';
import {
  createOccasion,
  deleteOccasion,
  getOccasions,
  updateOccasion,
} from '../controllers/occasionController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { occasionCreateSchema, occasionUpdateSchema } from '../models/schemas.js';
import { asyncHandler } from '../utils/apiResponse.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(getOccasions));
router.post('/', validateBody(occasionCreateSchema), asyncHandler(createOccasion));
router.put('/:id', validateBody(occasionUpdateSchema), asyncHandler(updateOccasion));
router.delete('/:id', asyncHandler(deleteOccasion));

export default router;

