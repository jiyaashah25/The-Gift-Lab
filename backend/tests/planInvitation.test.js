import test from 'node:test';
import assert from 'node:assert/strict';
import { updatePlan } from '../src/controllers/planController.js';
import { planUpdateSchema } from '../src/models/schemas.js';
import { AppError } from '../src/utils/apiResponse.js';

const INITIAL_PLAN = {
  title: 'Ananya birthday',
  recipientName: 'Ananya',
  occasion: 'Birthday',
  targetDate: '2026-12-20',
  budgetLimit: 5000,
  description: 'Ceramic coffee set',
  ownerId: 'owner-1',
  ownerEmail: 'jiya@example.com',
  ownerName: 'Jiya',
  collaboratorIds: [],
  collaborators: [],
  inviteCode: 'a1b2c3d4',
  ideas: [],
};

function createDependencies({ authError, sendEmailFn } = {}) {
  let plan = structuredClone(INITIAL_PLAN);
  const events = [];
  const ref = {
    async get() {
      return { id: 'plan-1', exists: true, data: () => structuredClone(plan) };
    },
    async update(updates) {
      events.push('update');
      plan = { ...plan, ...updates };
    },
  };
  const db = {
    collection(name) {
      assert.equal(name, 'sharedPlans');
      return { doc: (id) => (assert.equal(id, 'plan-1'), ref) };
    },
  };

  return {
    events,
    getPlan: () => plan,
    deps: {
      getDb: () => db,
      getAdminAuth: () => ({
        async getUserByEmail(email) {
          assert.equal(email, 'riya@example.com');
          if (authError) throw authError;
          return {
            uid: 'user-2',
            email: 'riya@example.com',
            displayName: 'Riya',
          };
        },
      }),
      sendSharedPlanInvitationEmailFn: async (invitation) => {
        events.push('email');
        if (sendEmailFn) return sendEmailFn(invitation);
        return { messageId: '<invite@brevo>' };
      },
    },
  };
}

function createRequest(email = 'riya@example.com') {
  return {
    params: { id: 'plan-1' },
    user: { uid: 'owner-1', email: 'jiya@example.com', name: 'Jiya' },
    validatedBody: { collaboratorEmail: email },
  };
}

function createResponse() {
  return {
    statusCode: 200,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
}

test('registered collaborator email is sent before membership update and success response', async () => {
  const { deps, events, getPlan } = createDependencies();
  const req = createRequest();
  const res = createResponse();
  let capturedInvitation;

  deps.sendSharedPlanInvitationEmailFn = async (invitation) => {
    events.push('email');
    capturedInvitation = invitation;
    return { messageId: '<invite@brevo>' };
  };

  await updatePlan(req, res, deps);

  assert.deepEqual(events, ['email', 'update']);
  assert.equal(capturedInvitation.toEmail, 'riya@example.com');
  assert.equal(capturedInvitation.toName, 'Riya');
  assert.equal(capturedInvitation.inviterName, 'Jiya');
  assert.equal(capturedInvitation.plan.inviteCode, 'a1b2c3d4');
  assert.equal(capturedInvitation.plan.title, 'Ananya birthday');
  assert.equal(res.payload.success, true);
  assert.deepEqual(getPlan().collaboratorIds, ['user-2']);
  assert.equal(getPlan().collaborators[0].email, 'riya@example.com');
});

test('unregistered email keeps the existing validation message and is not emailed', async () => {
  const { deps, events, getPlan } = createDependencies({
    authError: Object.assign(new Error('missing account'), { code: 'auth/user-not-found' }),
  });

  await assert.rejects(
    () => updatePlan(createRequest(), createResponse(), deps),
    (err) =>
      err instanceof AppError &&
      err.statusCode === 404 &&
      err.code === 'USER_NOT_FOUND' &&
      err.message.includes('No registered user found with email riya@example.com')
  );
  assert.deepEqual(events, []);
  assert.deepEqual(getPlan().collaboratorIds, []);
});

test('email provider failure does not add collaborator or return success', async () => {
  const { deps, events, getPlan } = createDependencies({
    sendEmailFn: async () => {
      throw new AppError(502, 'EMAIL_DELIVERY_FAILED', 'Failed to send transactional email via Brevo.');
    },
  });

  await assert.rejects(
    () => updatePlan(createRequest(), createResponse(), deps),
    (err) => err instanceof AppError && err.code === 'EMAIL_DELIVERY_FAILED'
  );
  assert.deepEqual(events, ['email']);
  assert.deepEqual(getPlan().collaboratorIds, []);
});

test('Firebase lookup outages are not misreported as unregistered users', async () => {
  const { deps } = createDependencies({
    authError: Object.assign(new Error('network failure'), { code: 'auth/internal-error' }),
  });
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(
      () => updatePlan(createRequest(), createResponse(), deps),
      (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'USER_LOOKUP_FAILED'
    );
  } finally {
    console.error = originalError;
  }
});

test('plan invitation schema normalizes email casing and rejects invalid addresses', () => {
  assert.equal(
    planUpdateSchema.parse({ collaboratorEmail: '  Riya@Example.com ' }).collaboratorEmail,
    'riya@example.com'
  );
  const invalid = planUpdateSchema.safeParse({ collaboratorEmail: 'not-an-email' });
  assert.equal(invalid.success, false);
  assert.ok(invalid.error.issues.some((issue) => issue.message === 'Enter a valid email address.'));
});
