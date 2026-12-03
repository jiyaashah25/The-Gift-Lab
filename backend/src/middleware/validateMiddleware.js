import { AppError } from '../utils/apiResponse.js';

function sanitizeValue(value) {
  if (typeof value === 'string') {
    return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  return value;
}

export function validateBody(schema) {
  return (req, _res, next) => {
    const sanitized = sanitizeValue(req.body ?? {});
    const parsed = schema.safeParse(sanitized);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload.', details));
    }
    req.validatedBody = parsed.data;
    return next();
  };
}

