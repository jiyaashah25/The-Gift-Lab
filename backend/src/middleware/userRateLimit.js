import rateLimit from 'express-rate-limit';

/**
 * Per-user rate limiter for expensive or email-sending routes.
 * Must run after requireAuth, so req.user is set. Each signed-in account gets its own budget,
 * so one user cannot exhaust another user's allowance from a shared IP address.
 */
export function createUserRateLimiter({ name, windowMs, max }) {
    return rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req) => `${name}:${req.user?.uid || 'anonymous'}`,
        handler: (_req, res) => {
            res.status(429).json({
                success: false,
                error: {
                    code: 'RATE_LIMITED',
                    message: 'Too many requests. Please wait a while before trying again.',
                },
            });
        },
    });
}

const HOUR = 60 * 60 * 1000;

// Gemini and product discovery: the most expensive call in the app.
export const recommendLimiter = createUserRateLimiter({ name: 'recommend', windowMs: HOUR, max: 20 });

// Shared-plan invitations send email, so cap how many a single owner can send.
export const invitationLimiter = createUserRateLimiter({ name: 'invitation', windowMs: HOUR, max: 20 });

// Test emails are only for checking delivery; a handful per hour is plenty.
export const testEmailLimiter = createUserRateLimiter({ name: 'test-email', windowMs: HOUR, max: 5 });