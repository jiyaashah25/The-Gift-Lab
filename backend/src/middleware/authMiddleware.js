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
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError(401, 'INVALID_TOKEN', 'Firebase ID token is invalid or expired.'));
  }
}

