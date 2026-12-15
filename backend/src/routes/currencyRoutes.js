import { Router } from 'express';
import { getExchangeRates } from '../services/currency/currencyService.js';
import { asyncHandler, sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get(
  '/rates',
  asyncHandler(async (req, res) => {
    const base = typeof req.query.base === 'string' ? req.query.base : 'INR';
    const payload = await getExchangeRates({ base });
    return sendSuccess(res, payload);
  })
);

export default router;
