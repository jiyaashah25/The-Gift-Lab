import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTestEmailHtml,
  sendSharedPlanInvitationEmail,
  sendTestEmail,
  sendTransactionalEmail,
} from '../src/services/email/emailService.js';
import { sendAuthenticatedTestEmail } from '../src/controllers/emailController.js';
import { env } from '../src/config/env.js';
import { AppError } from '../src/utils/apiResponse.js';

const TEST_CONFIG = {
  apiKey: 'xkeysib-test-only-dummy-key',
  senderEmail: 'thegiftlab35@gmail.com',
  senderName: 'TheGiftLab',
};

test('sendSharedPlanInvitationEmail sends escaped plan details and a configured acceptance URL via Brevo', async () => {
  let capturedUrl = '';
  let capturedInit = null;
  const token = 'secure-raw-invitation-token';
  const expiresAt = '2026-12-16T10:00:00.000Z';

  const result = await sendSharedPlanInvitationEmail(
    {
      toEmail: 'riya@example.com',
      toName: 'Riya',
      inviterName: "Jiya <script>alert('x')</script>",
      plan: {
        title: 'Ananya <img src=x onerror=alert(1)> birthday',
        occasion: '<b>Birthday</b>',
      },
      token,
      expiresAt,
    },
    {
      config: TEST_CONFIG,
      fetchFn: async (url, init) => {
        capturedUrl = url;
        capturedInit = init;
        return new Response(JSON.stringify({ messageId: '<invite-123@brevo>' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    }
  );

  assert.equal(capturedUrl, 'https://api.brevo.com/v3/smtp/email');
  const body = JSON.parse(capturedInit.body);
  assert.deepEqual(body.to, [{ email: 'riya@example.com', name: 'Riya' }]);
  assert.equal(body.tags.includes('shared-plan-invitation'), true);
  assert.ok(body.htmlContent.includes('Jiya &lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;'));
  assert.ok(body.htmlContent.includes('Ananya &lt;img src=x onerror=alert(1)&gt; birthday'));
  assert.ok(body.htmlContent.includes('&lt;b&gt;Birthday&lt;/b&gt;'));
  assert.ok(body.htmlContent.includes('Accept Invitation'));
  assert.ok(body.htmlContent.includes('expires on'));
  assert.ok(!body.htmlContent.includes('<script>'));
  assert.ok(!body.htmlContent.includes('<img'));
  assert.ok(body.textContent.includes("Jiya <script>alert('x')</script>"));
  assert.ok(body.textContent.includes('Ananya <img src=x onerror=alert(1)> birthday'));
  assert.ok(body.textContent.includes('Accept Invitation:'));
  assert.ok(body.textContent.includes('expires on'));

  const href = body.htmlContent.match(/<a href="([^"]+)"/)?.[1];
  assert.ok(href);
  const acceptUrl = new URL(href);
  const configuredBase =
    env.frontendUrls.find((url) => !url.includes('localhost') && !url.includes('127.0.0.1')) ||
    env.frontendUrls[0] ||
    'http://localhost:4200';
  assert.equal(acceptUrl.origin, new URL(configuredBase).origin);
  assert.equal(acceptUrl.pathname, '/plans');
  assert.equal(acceptUrl.searchParams.get('invitationToken'), token);
  assert.equal(result.messageId, '<invite-123@brevo>');
  assert.deepEqual(result.recipients, ['riya@example.com']);
});

test('buildTestEmailHtml escapes HTML input and includes Gift Lab branding', () => {
  const html = buildTestEmailHtml({
    recipientName: 'Jiya <script>alert(1)</script>',
    recipientEmail: 'jiya@example.com',
  });
  assert.ok(html.includes('The Gift Lab'));
  assert.ok(html.includes('#35251F'));
  assert.ok(html.includes('#F8F3EC'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('jiya@example.com'));
});

test('sendTransactionalEmail posts exact Brevo v3 payload and api-key header', async () => {
  let capturedUrl = '';
  let capturedInit = null;

  const mockFetch = async (url, init) => {
    capturedUrl = url;
    capturedInit = init;
    return new Response(JSON.stringify({ messageId: '<msg-123@brevo>' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await sendTestEmail(
    { toEmail: 'jiya@example.com', toName: 'Jiya Shah' },
    { config: TEST_CONFIG, fetchFn: mockFetch }
  );

  assert.equal(capturedUrl, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(capturedInit.method, 'POST');
  assert.equal(capturedInit.headers['api-key'], TEST_CONFIG.apiKey);
  assert.equal(capturedInit.headers['Content-Type'], 'application/json');

  const body = JSON.parse(capturedInit.body);
  assert.deepEqual(body.sender, {
    email: 'thegiftlab35@gmail.com',
    name: 'TheGiftLab',
  });
  assert.deepEqual(body.to, [{ email: 'jiya@example.com', name: 'Jiya Shah' }]);
  assert.equal(body.subject, 'The Gift Lab — Test Email Confirmation');
  assert.deepEqual(body.tags, ['test-email']);
  assert.ok(body.htmlContent.includes('Jiya Shah'));
  assert.ok(body.textContent.includes('thegiftlab35@gmail.com') === false);
  assert.ok(body.textContent.includes('jiya@example.com'));

  assert.equal(result.messageId, '<msg-123@brevo>');
  assert.deepEqual(result.recipients, ['jiya@example.com']);
  assert.deepEqual(result.sender, { email: 'thegiftlab35@gmail.com', name: 'TheGiftLab' });
});

test('sendTransactionalEmail fails with 503 when BREVO_API_KEY is missing', async () => {
  await assert.rejects(
    () =>
      sendTransactionalEmail(
        {
          to: { email: 'jiya@example.com' },
          subject: 'Hello',
          htmlContent: '<p>Test</p>',
        },
        {
          config: {
            apiKey: '',
            senderEmail: 'thegiftlab35@gmail.com',
            senderName: 'TheGiftLab',
          },
        }
      ),
    (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'EMAIL_NOT_CONFIGURED'
  );
});

test('sendTransactionalEmail validates recipient email before sending', async () => {
  let called = false;
  await assert.rejects(
    () =>
      sendTransactionalEmail(
        {
          to: { email: 'not-an-email' },
          subject: 'Hello',
          htmlContent: '<p>Test</p>',
        },
        {
          config: TEST_CONFIG,
          fetchFn: async () => {
            called = true;
            return new Response('{}', { status: 200 });
          },
        }
      ),
    (err) => err instanceof AppError && err.statusCode === 400 && err.code === 'INVALID_RECIPIENT'
  );
  assert.equal(called, false);
});

test('sendTransactionalEmail handles Brevo API error responses cleanly without leaking apiKey', async () => {
  const mockFetch = async () =>
    new Response(
      JSON.stringify({ code: 'unauthorized', message: 'Key not found' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );

  await assert.rejects(
    () =>
      sendTestEmail(
        { toEmail: 'jiya@example.com' },
        { config: TEST_CONFIG, fetchFn: mockFetch }
      ),
    (err) => {
      assert.ok(err instanceof AppError);
      assert.equal(err.statusCode, 502);
      assert.equal(err.code, 'EMAIL_PROVIDER_AUTH_FAILED');
      assert.equal(err.details.providerStatus, 401);
      assert.ok(!JSON.stringify(err).includes(TEST_CONFIG.apiKey));
      return true;
    }
  );
});

test('sendAuthenticatedTestEmail sends only to req.user.email and ignores body email', async () => {
  let sentTo = null;
  const req = {
    user: { uid: 'u1', email: 'authuser@example.com', name: 'Auth User' },
    body: { email: 'attacker@example.com', to: 'attacker@example.com' },
  };
  let statusCode = 200;
  let jsonPayload = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      jsonPayload = payload;
      return this;
    },
  };

  await sendAuthenticatedTestEmail(req, res, () => {}, {
    sendTestEmailFn: async ({ toEmail, toName }) => {
      sentTo = { toEmail, toName };
      return {
        messageId: '<msg-auth@brevo>',
        sender: { email: 'thegiftlab35@gmail.com', name: 'TheGiftLab' },
      };
    },
  });

  assert.equal(statusCode, 200);
  assert.deepEqual(sentTo, { toEmail: 'authuser@example.com', toName: 'Auth User' });
  assert.equal(jsonPayload.success, true);
  assert.equal(jsonPayload.data.to, 'authuser@example.com');
  assert.equal(jsonPayload.data.sent, true);
  assert.equal(jsonPayload.data.messageId, '<msg-auth@brevo>');
});

test('sendAuthenticatedTestEmail rejects authenticated user without email', async () => {
  const req = { user: { uid: 'u1', email: '' } };
  await assert.rejects(
    () => sendAuthenticatedTestEmail(req, {}, () => {}),
    (err) => err instanceof AppError && err.statusCode === 400 && err.code === 'USER_EMAIL_MISSING'
  );
});
