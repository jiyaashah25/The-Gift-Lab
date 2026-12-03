import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import admin from 'firebase-admin';
import { env, isFirebaseConfigured } from './env.js';
import { AppError } from '../utils/apiResponse.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let initialized = false;
let initError = null;

function initFirebaseAdmin() {
  if (admin.apps.length > 0) {
    initialized = true;
    return;
  }

  if (!isFirebaseConfigured()) {
    initError =
      'Firebase Admin SDK credentials are not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_PATH) in backend/.env.';
    return;
  }

  try {
    let credential;
    if (env.firebase.serviceAccountPath) {
      const resolvedPath = path.isAbsolute(env.firebase.serviceAccountPath)
        ? env.firebase.serviceAccountPath
        : path.resolve(__dirname, '../..', env.firebase.serviceAccountPath);
      const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
      credential = admin.credential.cert(serviceAccount);
    } else {
      credential = admin.credential.cert({
        projectId: env.firebase.projectId,
        clientEmail: env.firebase.clientEmail,
        privateKey: env.firebase.privateKey,
      });
    }

    admin.initializeApp({ credential });
    initialized = true;
    initError = null;
  } catch (err) {
    initError = `Failed to initialize Firebase Admin SDK: ${err.message}`;
    initialized = false;
  }
}

initFirebaseAdmin();

export function isFirebaseInitialized() {
  return initialized;
}

export function getFirebaseInitError() {
  return initError;
}

export function getSanitizedFirebaseError() {
  if (initialized) return null;
  if (!isFirebaseConfigured()) {
    return 'Firebase Admin credentials or service account file are missing.';
  }
  return 'Firebase Admin SDK failed to initialize. Verify your service account JSON format.';
}

export function getAdminAuth() {
  if (!initialized) {
    throw new AppError(503, 'FIREBASE_NOT_CONFIGURED', initError || 'Firebase Admin is unavailable.');
  }
  return admin.auth();
}

export function getDb() {
  if (!initialized) {
    throw new AppError(503, 'FIREBASE_NOT_CONFIGURED', initError || 'Cloud Firestore is unavailable.');
  }
  return admin.firestore();
}

export { admin };

