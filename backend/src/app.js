import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import {
  env,
  isBrevoConfigured,
  isFirebaseConfigured,
  isFlipkartConfigured,
  isGeminiConfigured,
  isSerpApiConfigured,
} from './config/env.js';
import { getSanitizedFirebaseError, isFirebaseInitialized } from './config/firebaseAdmin.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { sendSuccess } from './utils/apiResponse.js';
import userRoutes from './routes/userRoutes.js';
import giftRoutes from './routes/giftRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import planRoutes from './routes/planRoutes.js';
import occasionRoutes from './routes/occasionRoutes.js';
import giftCardRoutes from './routes/giftCardRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import emailRoutes from './routes/emailRoutes.js';
import productSyncRoutes from './routes/productSyncRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';
import currencyRoutes from './routes/currencyRoutes.js';

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.frontendUrls.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS policy.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-cron-secret', 'x-product-sync-secret', 'x-sync-trigger'],
  })
);

app.use(express.json({ limit: '100kb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  return sendSuccess(res, {
    service: 'the-gift-lab-backend',
    status: 'ok',
    timestamp: new Date().toISOString(),
    integrations: {
      firebaseConfigured: isFirebaseConfigured(),
      firebaseInitialized: isFirebaseInitialized(),
      firebaseDiagnostic: getSanitizedFirebaseError(),
      geminiConfigured: isGeminiConfigured(),
      brevoConfigured: isBrevoConfigured(),
      flipkartApiConfigured: isFlipkartConfigured(),
      serpApiConfigured: isSerpApiConfigured(),
      shopifyStorefrontFeedsEnabled: true,
    },
  });
});

app.use('/api/users', userRoutes);
app.use('/api/currency', currencyRoutes);
app.use('/api/gifts', giftRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/occasions', occasionRoutes);
app.use('/api/gift-cards', giftCardRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/emails', emailRoutes);
app.use('/api/product-sync', productSyncRoutes);
app.use('/api/feedback', feedbackRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;