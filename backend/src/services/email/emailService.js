import { env, isBrevoConfigured } from '../../config/env.js';
import { AppError } from '../../utils/apiResponse.js';

const BREVO_EMAIL_API_URL = 'https://api.brevo.com/v3/smtp/email';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_TIMEOUT_MS = 10000;

/**
 * Escapes HTML special characters so dynamic user fields render safely in HTML emails.
 */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Normalizes single or multiple recipient objects into Brevo's `to` array format.
 */
function normalizeRecipients(to) {
  const list = Array.isArray(to) ? to : [to];
  if (list.length === 0) {
    throw new AppError(400, 'INVALID_RECIPIENT', 'At least one email recipient is required.');
  }

  return list.map((entry) => {
    const email = typeof entry === 'string' ? entry.trim() : (entry?.email || '').trim();
    const name = typeof entry === 'object' && entry?.name ? String(entry.name).trim() : '';
    if (!email || !EMAIL_REGEX.test(email)) {
      throw new AppError(400, 'INVALID_RECIPIENT', 'Recipient email address is missing or invalid.');
    }
    return name ? { email, name } : { email };
  });
}

/**
 * Builds the branded HTML body for The Gift Lab transactional test email.
 */
export function buildTestEmailHtml({ recipientName, recipientEmail }) {
  const safeName = escapeHtml(recipientName || 'Gift Explorer');
  const safeEmail = escapeHtml(recipientEmail);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>The Gift Lab — Transactional Email Verification</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8F3EC;color:#35251F;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F3EC;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #B99B83;">
            <tr>
              <td style="background-color:#35251F;padding:24px 32px;color:#F8F3EC;">
                <p style="margin:0;font-size:11px;letter-spacing:2.4px;text-transform:uppercase;color:#B99B83;">
                  The Gift Lab · Transactional Delivery
                </p>
                <h1 style="margin:8px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:normal;color:#FFFFFF;">
                  Your gift notifications are connected.
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;">
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#35251F;">
                  Hello ${safeName},
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:#795747;">
                  This is a test transactional email from <strong style="color:#35251F;">The Gift Lab</strong>
                  sent via Brevo to confirm that your verified account address
                  (<span style="color:#35251F;">${safeEmail}</span>) can receive notifications cleanly.
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#E9DCCE;border:1px solid #B99B83;">
                  <tr>
                    <td style="padding:16px 20px;">
                      <p style="margin:0 0 6px;font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:#795747;">
                        Delivery Ready For
                      </p>
                      <p style="margin:0;font-size:14px;line-height:1.6;color:#35251F;">
                        Upcoming occasion alerts, shared gift plan updates, and personalized gifting reminders.
                      </p>
                    </td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#795747;">
                  Sent from The Gift Lab · Thoughtful gifting, curated with care.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Reusable Brevo v3 REST API transactional email sender.
 * Suitable for both test messages and future automated occasion reminders.
 */
export async function sendTransactionalEmail(
  { to, subject, htmlContent, textContent, replyTo, tags },
  options = {}
) {
  const brevoConfig = options.config || env.brevo;
  const configured = options.config
    ? Boolean(brevoConfig.apiKey && brevoConfig.senderEmail && brevoConfig.senderName)
    : isBrevoConfigured();

  if (!configured) {
    throw new AppError(
      503,
      'EMAIL_NOT_CONFIGURED',
      'Transactional email service is not configured on the server.'
    );
  }

  const normalizedTo = normalizeRecipients(to);
  const trimmedSubject = (subject || '').trim();
  if (!trimmedSubject) {
    throw new AppError(400, 'INVALID_EMAIL_PAYLOAD', 'Email subject is required.');
  }
  if (!htmlContent && !textContent) {
    throw new AppError(400, 'INVALID_EMAIL_PAYLOAD', 'Email content is required.');
  }

  const payload = {
    sender: {
      email: brevoConfig.senderEmail,
      name: brevoConfig.senderName,
    },
    to: normalizedTo,
    subject: trimmedSubject,
    ...(htmlContent ? { htmlContent } : {}),
    ...(textContent ? { textContent } : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(Array.isArray(tags) && tags.length > 0 ? { tags } : {}),
  };

  const fetchFn = options.fetchFn || globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchFn(BREVO_EMAIL_API_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'api-key': brevoConfig.apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new AppError(504, 'EMAIL_PROVIDER_TIMEOUT', 'Brevo API request timed out.');
    }
    throw new AppError(502, 'EMAIL_PROVIDER_UNREACHABLE', 'Unable to reach Brevo email service.');
  } finally {
    clearTimeout(timer);
  }

  let responseBody = null;
  try {
    responseBody = await response.json();
  } catch {
    responseBody = null;
  }

  if (!response.ok) {
    const providerMessage = responseBody?.message || `Brevo API responded with HTTP ${response.status}.`;
    const isAuthError = response.status === 401 || response.status === 403;
    throw new AppError(
      502,
      isAuthError ? 'EMAIL_PROVIDER_AUTH_FAILED' : 'EMAIL_DELIVERY_FAILED',
      isAuthError
        ? 'Brevo API authentication failed. Verify BREVO_API_KEY and sender configuration.'
        : 'Failed to send transactional email via Brevo.',
      {
        providerStatus: response.status,
        providerCode: responseBody?.code || null,
        providerMessage,
      }
    );
  }

  return {
    messageId: responseBody?.messageId || null,
    recipients: normalizedTo.map((recipient) => recipient.email),
    sender: {
      email: brevoConfig.senderEmail,
      name: brevoConfig.senderName,
    },
  };
}

/**
 * Sends a branded verification test email using Brevo.
 */
export async function sendTestEmail({ toEmail, toName }, options = {}) {
  const safeRecipientName = toName || (toEmail ? toEmail.split('@')[0] : 'Gift Explorer');
  const htmlContent = buildTestEmailHtml({
    recipientName: safeRecipientName,
    recipientEmail: toEmail,
  });
  const textContent = [
    `Hello ${safeRecipientName},`,
    '',
    'This is a test transactional email from The Gift Lab sent via Brevo.',
    `Verified recipient: ${toEmail}`,
    '',
    'Your email setup is ready for upcoming occasion reminders and gift notifications.',
  ].join('\n');

  return sendTransactionalEmail(
    {
      to: [{ email: toEmail, name: safeRecipientName }],
      subject: 'The Gift Lab — Test Email Confirmation',
      htmlContent,
      textContent,
      tags: ['test-email'],
    },
    options
  );
}
