import { sendTestEmail } from '../services/email/emailService.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function sendAuthenticatedTestEmail(req, res, next, deps = {}) {
  const userEmail = (req.user?.email || '').trim();
  if (!userEmail) {
    throw new AppError(
      400,
      'USER_EMAIL_MISSING',
      'Authenticated account does not have an email address.'
    );
  }

  const sendFn = deps.sendTestEmailFn || sendTestEmail;
  const result = await sendFn({
    toEmail: userEmail,
    toName: req.user?.name || '',
  });

  return sendSuccess(res, {
    sent: true,
    to: userEmail,
    messageId: result.messageId,
    sender: result.sender,
    sentAt: new Date().toISOString(),
  });
}
