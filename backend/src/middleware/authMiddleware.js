import { getAdminAuth } from '../config/firebaseAdmin.js';
import { AppError } from '../utils/apiResponse.js';

export async function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing or malformed Authorization Bearer token.');
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Firebase ID token is empty.');
    }

    const decoded = await getAdminAuth().verifyIdToken(idToken);
    req.user = {
      uid: decoded.uid,
      email: decoded.email || '',
      name: decoded.name || '',
      picture: decoded.picture || '',
      emailVerified: decoded.email_verified === true,
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(401, 'INVALID_TOKEN', 'Firebase ID token is invalid or expired.'));
  }
}

/**
 * Gate for actions that send email or act on an email address (invitations, test mail).
 * Must run after requireAuth. Firebase sets email_verified only after the link has been clicked.
 */
export function requireVerifiedEmail(req, _res, next) {
  if (req.user?.emailVerified === true) {
    return next();
  }
  return next(
    new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verify your email address before using this feature. Check your inbox for the verification link.'
    )
  );
}