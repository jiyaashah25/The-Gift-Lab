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

function getAppBaseUrl() {
  const configured = Array.isArray(env.frontendUrls) ? env.frontendUrls : [];
  const preferred = configured.find((url) => !url.includes('localhost') && !url.includes('127.0.0.1'));
  return (preferred || configured[0] || 'http://localhost:4200').replace(/\/+$/, '');
}

function formatInvitationExpiry(expiresAt) {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return String(expiresAt || '');
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date);
}

function buildPlanInvitationAcceptUrl(token) {
  const url = new URL(`${getAppBaseUrl()}/plans`);
  url.searchParams.set('invitationToken', token);
  return url.toString();
}

/**
 * Sends a shared-plan invitation through the configured Brevo transactional sender.
 */
export async function sendSharedPlanInvitationEmail(
  { toEmail, toName, inviterName, plan, token, expiresAt },
  options = {}
) {
  const safeToName = escapeHtml(toName || toEmail.split('@')[0] || 'Gift Explorer');
  const safeInviterName = escapeHtml(inviterName || 'A Gift Lab member');
  const safePlanTitle = escapeHtml(plan?.title || 'a shared gift plan');
  const safeOccasion = escapeHtml(plan?.occasion || '');
  const expiryLabel = formatInvitationExpiry(expiresAt);
  const safeExpiry = escapeHtml(expiryLabel);
  const acceptUrl = buildPlanInvitationAcceptUrl(token);
  const safeAcceptUrl = escapeHtml(acceptUrl);

  const htmlContent = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>The Gift Lab — Shared Plan Invitation</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8F3EC;color:#35251F;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F3EC;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #B99B83;">
            <tr>
              <td style="background-color:#35251F;padding:24px 32px;color:#F8F3EC;">
                <p style="margin:0;font-size:11px;letter-spacing:2.4px;text-transform:uppercase;color:#B99B83;">
                  The Gift Lab · Shared Plan
                </p>
                <h1 style="margin:8px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:normal;color:#FFFFFF;">
                  You're invited to plan together.
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;">
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#35251F;">
                  Hello ${safeToName},
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:#795747;">
                  <strong style="color:#35251F;">${safeInviterName}</strong> invited you to collaborate on
                  <strong style="color:#35251F;">${safePlanTitle}</strong>${safeOccasion ? ` for ${safeOccasion}` : ''}.
                  Sign in to The Gift Lab and accept the invitation to join the plan.
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 12px;">
                  <tr>
                    <td style="background-color:#35251F;border-radius:2px;">
                      <a href="${safeAcceptUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:13px;font-weight:600;letter-spacing:0.6px;color:#FFFFFF;text-decoration:none;">
                        Accept Invitation
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#795747;">
                  This invitation link expires on <strong style="color:#35251F;">${safeExpiry}</strong>.
                  You will not join the plan unless you accept it.
                </p>
                <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#795747;">
                  If the button does not work, copy this link into your browser: ${safeAcceptUrl}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textContent = [
    `Hello ${toName || toEmail.split('@')[0] || 'Gift Explorer'},`,
    '',
    `${inviterName || 'A Gift Lab member'} invited you to collaborate on ${plan?.title || 'a shared gift plan'}${plan?.occasion ? ` for ${plan.occasion}` : ''}.`,
    'Sign in to The Gift Lab and accept the invitation to join the plan.',
    '',
    `Accept Invitation: ${acceptUrl}`,
    '',
    `This invitation link expires on ${expiryLabel}.`,
    'You will not join the plan unless you accept it.',
  ].join('\n');

  return sendTransactionalEmail(
    {
      to: [{ email: toEmail, name: toName || undefined }],
      subject: "You're invited to a shared gift plan — The Gift Lab",
      htmlContent,
      textContent,
      tags: ['shared-plan-invitation'],
    },
    options
  );
}

function formatHumanDate(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) {
    return String(isoDate || '');
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function formatCountdownHeadline(daysLeft) {
  if (daysLeft === 0) return 'Celebration Day Is Today!';
  if (daysLeft === 1) return 'Just 1 Day Away';
  return `${daysLeft} Days To Go`;
}

/**
 * Builds the branded HTML body for an occasion reminder email.
 */
export function buildOccasionReminderEmailHtml({
  userName,
  recipientName,
  occasionType,
  occurrenceDate,
  daysLeft,
  notes,
  appUrl,
}) {
  const safeUserName = escapeHtml(userName || 'Gift Explorer');
  const safeRecipient = escapeHtml(recipientName);
  const safeType = escapeHtml(occasionType);
  const safeDate = escapeHtml(formatHumanDate(occurrenceDate));
  const safeCountdown = escapeHtml(formatCountdownHeadline(daysLeft));
  const safeNotes = notes ? escapeHtml(notes) : '';
  const targetUrl = escapeHtml(`${(appUrl || getAppBaseUrl()).replace(/\/+$/, '')}/quiz`);
  const occasionsUrl = escapeHtml(`${(appUrl || getAppBaseUrl()).replace(/\/+$/, '')}/occasions`);

  const leadText =
    daysLeft === 0
      ? `Today is <strong>${safeRecipient}</strong>'s <strong>${safeType}</strong>. If you still need a thoughtful last-minute gift or digital greeting card, The Gift Lab is ready to help.`
      : daysLeft === 1
        ? `Tomorrow is <strong>${safeRecipient}</strong>'s <strong>${safeType}</strong> (${safeDate}). There is still time to finalize the perfect present.`
        : `<strong>${safeRecipient}</strong>'s <strong>${safeType}</strong> is coming up in <strong>${daysLeft} days</strong> (${safeDate}). Start exploring personalized gift ideas while delivery windows are still comfortable.`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>The Gift Lab — Occasion Reminder</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8F3EC;color:#35251F;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F3EC;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #B99B83;">
            <tr>
              <td style="background-color:#35251F;padding:26px 32px;color:#F8F3EC;">
                <p style="margin:0;font-size:11px;letter-spacing:2.2px;text-transform:uppercase;color:#B99B83;">
                  The Gift Lab · Occasion Reminder
                </p>
                <h1 style="margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:normal;line-height:1.25;color:#FFFFFF;">
                  ${safeCountdown}
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;">
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#35251F;">
                  Hello ${safeUserName},
                </p>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:#795747;">
                  ${leadText}
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#E9DCCE;border:1px solid #B99B83;">
                  <tr>
                    <td style="padding:18px 22px;">
                      <p style="margin:0 0 6px;font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:#795747;">
                        Saved Occasion
                      </p>
                      <p style="margin:0 0 6px;font-family:Georgia,'Times New Roman',serif;font-size:20px;color:#35251F;">
                        ${safeRecipient} — ${safeType}
                      </p>
                      <p style="margin:0;font-size:13px;color:#795747;">
                        Date: <strong style="color:#35251F;">${safeDate}</strong>
                      </p>
                      ${
                        safeNotes
                          ? `<p style="margin:10px 0 0;padding-top:10px;border-top:1px solid #B99B83;font-size:13px;line-height:1.5;color:#35251F;">Notes: ${safeNotes}</p>`
                          : ''
                      }
                    </td>
                  </tr>
                </table>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 12px;">
                  <tr>
                    <td style="background-color:#35251F;border-radius:2px;">
                      <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:13px;font-weight:600;letter-spacing:0.6px;color:#FFFFFF;text-decoration:none;">
                        Find the Perfect Gift →
                      </a>
                    </td>
                    <td style="padding-left:16px;">
                      <a href="${occasionsUrl}" target="_blank" rel="noopener noreferrer" style="font-size:13px;color:#35251F;text-decoration:underline;">
                        Manage Occasions
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#795747;">
                  Sent automatically by The Gift Lab based on your saved reminder preferences (Asia/Kolkata schedule).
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
 * Sends an occasion reminder email via Brevo transactional API.
 */
export async function sendOccasionReminderEmail(
  { toEmail, userName, recipientName, occasionType, occurrenceDate, daysLeft, notes, appUrl },
  options = {}
) {
  const safeName = userName || (toEmail ? toEmail.split('@')[0] : 'Gift Explorer');
  const subject =
    daysLeft === 0
      ? `Today is ${recipientName}'s ${occasionType}! — The Gift Lab`
      : daysLeft === 1
        ? `Tomorrow is ${recipientName}'s ${occasionType} — The Gift Lab`
        : `In ${daysLeft} days: ${recipientName}'s ${occasionType} — The Gift Lab`;

  const htmlContent = buildOccasionReminderEmailHtml({
    userName: safeName,
    recipientName,
    occasionType,
    occurrenceDate,
    daysLeft,
    notes,
    appUrl,
  });

  const textContent = [
    `Hello ${safeName},`,
    '',
    daysLeft === 0
      ? `Today is ${recipientName}'s ${occasionType} (${occurrenceDate}).`
      : daysLeft === 1
        ? `Tomorrow is ${recipientName}'s ${occasionType} (${occurrenceDate}).`
        : `${recipientName}'s ${occasionType} is in ${daysLeft} days (${occurrenceDate}).`,
    notes ? `Notes: ${notes}` : '',
    '',
    `Explore gift ideas: ${(appUrl || getAppBaseUrl()).replace(/\/+$/, '')}/quiz`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail(
    {
      to: [{ email: toEmail, name: safeName }],
      subject,
      htmlContent,
      textContent,
      tags: ['occasion-reminder', `offset-${daysLeft}`],
    },
    options
  );
}
