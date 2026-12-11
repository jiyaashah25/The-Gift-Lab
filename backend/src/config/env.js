import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parsePositiveInt(raw, fallback) {
  const value = Number.parseInt(String(raw ?? ''), 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function parseAllowedOrigins(raw) {
  if (!raw) return ['http://localhost:4200'];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrls: parseAllowedOrigins(process.env.FRONTEND_URL),
  gemini: {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  },
  firebase: {
    projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
    clientEmail: (process.env.FIREBASE_CLIENT_EMAIL || '').trim(),
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim(),
    serviceAccountPath: (process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '').trim(),
  },
  flipkart: {
    affiliateId: (process.env.FLIPKART_AFFILIATE_ID || '').trim(),
    affiliateToken: (process.env.FLIPKART_AFFILIATE_TOKEN || '').trim(),
  },
  brevo: {
    apiKey: (process.env.BREVO_API_KEY || '').trim(),
    senderEmail: (process.env.BREVO_SENDER_EMAIL || 'thegiftlab35@gmail.com').trim(),
    senderName: (process.env.BREVO_SENDER_NAME || 'TheGiftLab').trim(),
  },
  reminderCronSecret: (process.env.REMINDER_CRON_SECRET || '').trim(),
  serpApi: {
    apiKey: (process.env.SERPAPI_API_KEY || '').trim(),
    dailySearchLimit: parsePositiveInt(process.env.SERPAPI_DAILY_SEARCH_LIMIT, 4),
    maxSearchesPerRun: parsePositiveInt(process.env.SERPAPI_MAX_SEARCHES_PER_RUN, 4),
    maxLookupsPerRun: parsePositiveInt(process.env.SERPAPI_MAX_LOOKUPS_PER_RUN, 1),
  },
  // Serper is a fallback only. Its limits are deliberately small and separate from SerpApi's.
  serper: {
    apiKey: (process.env.SERPER_API_KEY || '').trim(),
    dailySearchLimit: parsePositiveInt(process.env.SERPER_DAILY_SEARCH_LIMIT, 2),
    maxSearchesPerRun: parsePositiveInt(process.env.SERPER_MAX_SEARCHES_PER_RUN, 1),
  },
  productSyncSecret: (process.env.PRODUCT_SYNC_SECRET || '').trim(),
};

export function isGeminiConfigured() {
  return Boolean(env.gemini.apiKey && !env.gemini.apiKey.includes('your_gemini_api_key'));
}

export function isFirebaseConfigured() {
  if (env.firebase.serviceAccountPath) {
    const resolvedPath = path.isAbsolute(env.firebase.serviceAccountPath)
      ? env.firebase.serviceAccountPath
      : path.resolve(__dirname, '../..', env.firebase.serviceAccountPath);
    return fs.existsSync(resolvedPath);
  }
  return Boolean(
    env.firebase.projectId &&
    !env.firebase.projectId.includes('your_firebase_project_id') &&
    env.firebase.clientEmail &&
    !env.firebase.clientEmail.includes('xxxxx') &&
    env.firebase.privateKey &&
    !env.firebase.privateKey.includes('YOUR_PRIVATE_KEY_HERE')
  );
}

export function isFlipkartConfigured() {
  return Boolean(env.flipkart.affiliateId && env.flipkart.affiliateToken);
}

export function isBrevoConfigured() {
  return Boolean(
    env.brevo.apiKey &&
    !env.brevo.apiKey.includes('your_brevo_api_key') &&
    env.brevo.senderEmail &&
    env.brevo.senderName
  );
}

export function isSerperConfigured() {
  return Boolean(env.serper.apiKey && !env.serper.apiKey.includes('your_serper_api_key'));
}

export function isSerpApiConfigured() {
  return Boolean(env.serpApi.apiKey && !env.serpApi.apiKey.includes('your_serpapi_api_key'));
}