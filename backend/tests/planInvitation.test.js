import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  INVITATION_SENDING_LEASE_MS,
  acceptPlanInvitation,
  createPlanInvitation,
  declinePlanInvitation,
  getPlanInvitations,
  previewPlanInvitation,
  updatePlan,
} from '../src/controllers/planController.js';
import { planInvitationSchema } from '../src/models/schemas.js';
import { AppError } from '../src/utils/apiResponse.js';

const INITIAL_PLAN = {
  title: 'Ananya birthday',
  recipientName: 'Ananya',
  occasion: 'Birthday',
  ownerId: 'owner-1',
  ownerEmail: 'jiya@example.com',
  ownerName: 'Jiya',
  collaboratorIds: [],
  collaborators: [],
  inviteCode: 'a1b2c3d4',
  ideas: [],
};

function createDependencies({
  plan = INITIAL_PLAN,
  authError,
  invitee = { uid: 'user-2', email: 'riya@example.com', displayName: 'Riya' },
  existingInvitation,
  sendEmailFn,
  initialInvitations = [],
  planMissing = false,
} = {}) {
  let storedPlan = planMissing ? null : structuredClone(plan);
  const invitations = new Map();
  for (const { id, invitation } of initialInvitations) {
    invitations.set(id, structuredClone(invitation));
  }
  const sentEmails = [];
  const planRef = { collectionName: 'sharedPlans', id: 'plan-1' };
  const invitationRef = (id) => ({ collectionName: 'planInvitations', id });

  const db = {
    collection(name) {
      const collection = {
        doc(id) {
          return name === 'sharedPlans' ? planRef : invitationRef(id);
        },
      };
      if (name === 'planInvitations') {
        collection.where = (field, _operator, expected) => {
          const query = {
            limit() {
              return query;
            },
            async get() {
              const docs = [...invitations.entries()]
                .filter(([, value]) => value[field] === expected)
                .map(([id, value]) => ({
                  id,
                  ref: invitationRef(id),
                  data: () => structuredClone(value),
                }));
              return { empty: docs.length === 0, docs };
            },
          };
          return query;
        };
      }
      return collection;
    },
    async runTransaction(callback) {
      const writes = [];
      const transaction = {
        async get(ref) {
          if (ref.collectionName === 'sharedPlans') {
            return { exists: storedPlan !== null, id: ref.id, data: () => structuredClone(storedPlan) };
          }
          const value = invitations.get(ref.id) || existingInvitation;
          return { exists: value !== undefined, data: () => structuredClone(value) };
        },
        set(ref, value) {
          writes.push({ ref, value, merge: false });
        },
        update(ref, value) {
          writes.push({ ref, value, merge: true });
        },
      };
      const result = await callback(transaction);
      for (const { ref, value, merge } of writes) {
        if (ref.collectionName === 'sharedPlans') {
          storedPlan = merge ? { ...storedPlan, ...structuredClone(value) } : structuredClone(value);
          continue;
        }
        const previous = invitations.get(ref.id);
        invitations.set(ref.id, merge ? { ...previous, ...structuredClone(value) } : structuredClone(value));
      }
      return result;
    },
    async collectionDocGet() {
      return { exists: storedPlan !== null, data: () => structuredClone(storedPlan) };
    },
  };
  planRef.get = db.collectionDocGet;

  return {
    getPlan: () => storedPlan,
    invitations,
    sentEmails,
    deps: {
      getDb: () => db,
      getAdminAuth: () => ({
        async getUserByEmail(email) {
          assert.equal(email, 'riya@example.com');
          if (authError) throw authError;
          return invitee;
        },
      }),
      sendSharedPlanInvitationEmailFn: async (email) => {
        sentEmails.push(email);
        if (sendEmailFn) return sendEmailFn(email);
        return { messageId: '<invite@brevo>' };
      },
    },
  };
}

function createInvitationFixture({
  token = Buffer.alloc(32, 7).toString('base64url'),
  id = 'invitation-1',
  overrides = {},
} = {}) {
  return {
    token,
    id,
    invitation: {
      planId: 'plan-1',
      inviteeUid: 'user-2',
      inviteeEmail: 'riya@example.com',
      invitedByUid: 'owner-1',
      invitedByName: 'Jiya',
      status: 'pending',
      emailStatus: 'accepted_by_provider',
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      ...overrides,
    },
  };
}

const GENERIC_RESPONSE = {
  status: 'invitation_requested',
  message: 'If an account exists for this email, an invitation has been sent.',
};

function createRequest(email = 'riya@example.com', uid = 'owner-1') {
  return {
    params: { id: 'plan-1' },
    user: { uid, email: 'jiya@example.com', name: 'Jiya' },
    validatedBody: { email },
  };
}

function createTokenRequest(token, user = { uid: 'user-2', email: 'Riya@Example.com', name: 'Riya' }) {
  return {
    user,
    validatedBody: { token },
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

test('registered email creates a pending invitation and sends email without changing collaborators', async () => {
  const { deps, invitations, getPlan, sentEmails } = createDependencies();
  const originalCollaboratorIds = [...getPlan().collaboratorIds];
  const originalCollaborators = [...getPlan().collaborators];
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.equal(invitations.size, 1);
  const invitation = [...invitations.values()][0];
  assert.deepEqual(
    {
      planId: invitation.planId,
      inviteeUid: invitation.inviteeUid,
      inviteeEmail: invitation.inviteeEmail,
      invitedByUid: invitation.invitedByUid,
      invitedByName: invitation.invitedByName,
      status: invitation.status,
    },
    {
      planId: 'plan-1',
      inviteeUid: 'user-2',
      inviteeEmail: 'riya@example.com',
      invitedByUid: 'owner-1',
      invitedByName: 'Jiya',
      status: 'pending',
    }
  );
  assert.ok(Number.isFinite(Date.parse(invitation.createdAt)));
  assert.ok(Number.isFinite(Date.parse(invitation.expiresAt)));
  assert.match(invitation.tokenHash, /^[a-f0-9]{64}$/);
  assert.equal('tokenHash' in res.payload.data, false);
  assert.deepEqual(res.payload.data, GENERIC_RESPONSE);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].toEmail, 'riya@example.com');
  assert.equal(sentEmails[0].toName, 'Riya');
  assert.equal(sentEmails[0].inviterName, 'Jiya');
  assert.deepEqual(sentEmails[0].plan, { title: 'Ananya birthday', occasion: 'Birthday' });
  assert.equal(
    invitation.tokenHash,
    crypto.createHash('sha256').update(sentEmails[0].token).digest('hex')
  );
  assert.equal(JSON.stringify(invitation).includes(sentEmails[0].token), false);
  assert.equal('token' in invitation, false);
  assert.equal(JSON.stringify(res.payload).includes(sentEmails[0].token), false);
  assert.deepEqual(getPlan().collaboratorIds, originalCollaboratorIds);
  assert.deepEqual(getPlan().collaborators, originalCollaborators);
});

test('unregistered email gets the same response as a registered one, and no invitation is created', async () => {
  const { deps, invitations, sentEmails } = createDependencies({
    authError: Object.assign(new Error('missing account'), { code: 'auth/user-not-found' }),
  });
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.payload.data, GENERIC_RESPONSE);
  assert.equal(invitations.size, 0);
  assert.equal(sentEmails.length, 0);
});

test('existing accepted collaborator gets the generic response and is not invited again', async () => {
  const { deps, invitations, sentEmails } = createDependencies({
    plan: { ...INITIAL_PLAN, collaboratorIds: ['user-2'] },
  });
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.payload.data, GENERIC_RESPONSE);
  assert.equal(invitations.size, 0);
  assert.equal(sentEmails.length, 0);
});

test('duplicate pending invitation gets the generic response and sends no second email', async () => {
  const { deps, invitations, sentEmails } = createDependencies({
    existingInvitation: {
      planId: 'plan-1',
      inviteeUid: 'user-2',
      status: 'pending',
      emailStatus: 'accepted_by_provider',
      emailAcceptedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
  });
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.payload.data, GENERIC_RESPONSE);
  assert.equal(invitations.size, 0);
  assert.equal(sentEmails.length, 0);
});

const MINUTE = 60_000;
const SEVEN_DAYS = 7 * 24 * 60 * MINUTE;

function sendingInvitation(overrides = {}) {
  return {
    planId: 'plan-1',
    inviteeUid: 'user-2',
    inviteeEmail: 'riya@example.com',
    invitedByUid: 'owner-1',
    status: 'sending',
    emailStatus: 'sending',
    tokenHash: 'a'.repeat(64),
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SEVEN_DAYS).toISOString(),
    ...overrides,
  };
}

test('new invitations record a short sending lease', async () => {
  const { deps, invitations } = createDependencies();
  const before = Date.now();

  await createPlanInvitation(createRequest(), createResponse(), deps);

  const invitation = [...invitations.values()][0];
  const leaseEnd = Date.parse(invitation.sendingLeaseExpiresAt);
  assert.ok(leaseEnd >= before + INVITATION_SENDING_LEASE_MS);
  assert.ok(leaseEnd <= Date.now() + INVITATION_SENDING_LEASE_MS);
  assert.ok(leaseEnd < Date.parse(invitation.expiresAt), 'lease must be far shorter than the 7 day invitation');
});

test('an invitation that is still being sent is not sent a second time', async () => {
  const { deps, invitations, sentEmails } = createDependencies({
    existingInvitation: sendingInvitation({
      sendingLeaseExpiresAt: new Date(Date.now() + MINUTE).toISOString(),
    }),
  });
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.payload.data, GENERIC_RESPONSE);
  assert.equal(sentEmails.length, 0);
  assert.equal(invitations.size, 0);
});

test('an orphaned invitation stuck in sending can be re-invited once its lease has expired', async () => {
  const stale = sendingInvitation({
    createdAt: new Date(Date.now() - 10 * MINUTE).toISOString(),
    sendingLeaseExpiresAt: new Date(Date.now() - 8 * MINUTE).toISOString(),
  });
  const { deps, invitations, sentEmails } = createDependencies({ existingInvitation: stale });
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.equal(sentEmails.length, 1, 'a fresh email is sent');
  const invitation = [...invitations.values()][0];
  assert.equal(invitation.status, 'pending');
  assert.equal(invitation.emailStatus, 'accepted_by_provider');
  assert.notEqual(invitation.tokenHash, stale.tokenHash, 'the orphaned token is replaced');
});

test('legacy sending invitations without a lease field fall back to their creation time', async () => {
  const legacyStale = sendingInvitation({ createdAt: new Date(Date.now() - 10 * MINUTE).toISOString() });
  const stale = createDependencies({ existingInvitation: legacyStale });
  await createPlanInvitation(createRequest(), createResponse(), stale.deps);
  assert.equal(stale.sentEmails.length, 1);

  const legacyFresh = sendingInvitation({ createdAt: new Date().toISOString() });
  const fresh = createDependencies({ existingInvitation: legacyFresh });
  await createPlanInvitation(createRequest(), createResponse(), fresh.deps);
  assert.equal(fresh.sentEmails.length, 0);
});

test('an invitation with an unreadable timestamp does not block re-inviting forever', async () => {
  const broken = sendingInvitation({ createdAt: undefined, sendingLeaseExpiresAt: undefined });
  const { deps, sentEmails } = createDependencies({ existingInvitation: broken });

  await createPlanInvitation(createRequest(), createResponse(), deps);

  assert.equal(sentEmails.length, 1);
});

test('Brevo failure returns the generic response, marks the invitation failed, and grants no plan access', async () => {
  const { deps, invitations, getPlan, sentEmails } = createDependencies({
    sendEmailFn: async () => {
      throw new AppError(502, 'EMAIL_DELIVERY_FAILED', 'Brevo rejected the message.', {
        providerStatus: 503,
        providerCode: 'temporarily_unavailable',
      });
    },
  });
  const failureResponse = createResponse();
  const originalError = console.error;
  console.error = () => { };
  try {
    await createPlanInvitation(createRequest(), failureResponse, deps);
  } finally {
    console.error = originalError;
  }

  assert.equal(failureResponse.statusCode, 202);
  assert.deepEqual(failureResponse.payload.data, GENERIC_RESPONSE);
  assert.equal(sentEmails.length, 1);
  assert.equal(invitations.size, 1);
  const invitation = [...invitations.values()][0];
  assert.equal(invitation.status, 'failed');
  assert.equal(invitation.emailStatus, 'failed');
  assert.match(invitation.tokenHash, /^[a-f0-9]{64}$/);
  assert.equal(invitation.emailFailureCode, 'EMAIL_DELIVERY_FAILED');
  assert.equal(invitation.emailProviderStatus, 503);
  assert.deepEqual(getPlan().collaboratorIds, []);
  assert.deepEqual(getPlan().collaborators, []);
});

test('retry after email failure reuses the same invitation document', async () => {
  let shouldFail = true;
  const { deps, invitations, sentEmails } = createDependencies({
    sendEmailFn: async () => {
      if (shouldFail) {
        shouldFail = false;
        throw new AppError(502, 'EMAIL_DELIVERY_FAILED', 'Brevo rejected the message.');
      }
      return { messageId: '<retry@brevo>' };
    },
  });
  const originalError = console.error;
  console.error = () => { };
  try {
    await createPlanInvitation(createRequest(), createResponse(), deps);
  } finally {
    console.error = originalError;
  }

  const initialDocumentIds = [...invitations.keys()];
  const retryResponse = createResponse();
  await createPlanInvitation(createRequest(), retryResponse, deps);

  assert.equal(sentEmails.length, 2);
  assert.deepEqual([...invitations.keys()], initialDocumentIds);
  assert.equal(invitations.size, 1);
  assert.equal([...invitations.values()][0].status, 'pending');
  assert.equal(retryResponse.statusCode, 202);
  assert.deepEqual(retryResponse.payload.data, GENERIC_RESPONSE);
});

test('non-owner cannot invite', async () => {
  const { deps, invitations } = createDependencies();

  await assert.rejects(
    () => createPlanInvitation(createRequest('riya@example.com', 'user-2'), createResponse(), deps),
    (err) => err instanceof AppError && err.statusCode === 403 && err.code === 'FORBIDDEN'
  );
  assert.equal(invitations.size, 0);
});

test('Firebase service errors are not reported as unregistered emails', async () => {
  const { deps, invitations } = createDependencies({
    authError: Object.assign(new Error('network failure'), { code: 'auth/internal-error' }),
  });

  await assert.rejects(
    () => createPlanInvitation(createRequest(), createResponse(), deps),
    (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'USER_LOOKUP_FAILED'
  );
  assert.equal(invitations.size, 0);
});

test('the plan owner gets the generic response and is not invited', async () => {
  const { deps, invitations, sentEmails } = createDependencies({
    invitee: { uid: 'owner-1', email: 'jiya@example.com', displayName: 'Jiya' },
  });
  const res = createResponse();

  await createPlanInvitation(createRequest(), res, deps);

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.payload.data, GENERIC_RESPONSE);
  assert.equal(invitations.size, 0);
  assert.equal(sentEmails.length, 0);
});

test('legacy collaboratorEmail update cannot grant membership', async () => {
  await assert.rejects(
    () =>
      updatePlan(
        {
          validatedBody: { collaboratorEmail: 'riya@example.com' },
        },
        createResponse()
      ),
    (err) =>
      err instanceof AppError &&
      err.statusCode === 400 &&
      err.code === 'INVITATION_ENDPOINT_REQUIRED'
  );
});

test('invitation schema trims and lowercases email and rejects invalid addresses', () => {
  assert.equal(planInvitationSchema.parse({ email: '  Riya@Example.com ' }).email, 'riya@example.com');
  const invalid = planInvitationSchema.safeParse({ email: 'not-an-email' });
  assert.equal(invalid.success, false);
  assert.ok(invalid.error.issues.some((issue) => issue.message === 'Enter a valid email address.'));
});

test('valid invitation acceptance atomically adds an accepted collaborator', async () => {
  const fixture = createInvitationFixture();
  const { deps, invitations, getPlan } = createDependencies({
    initialInvitations: [fixture],
  });
  const res = createResponse();

  assert.equal(getPlan().collaborators.length + 1, 1);
  await acceptPlanInvitation(createTokenRequest(fixture.token), res, deps);

  assert.equal(res.payload.success, true);
  assert.equal(res.payload.data.id, 'plan-1');
  assert.deepEqual(getPlan().collaboratorIds, ['user-2']);
  assert.equal(getPlan().collaborators.length + 1, 2);
  assert.equal(getPlan().collaborators.length, 1);
  assert.equal(getPlan().collaborators[0].uid, 'user-2');
  assert.equal(getPlan().collaborators[0].email, 'riya@example.com');
  assert.equal(getPlan().collaborators[0].name, 'Riya');
  assert.ok(Number.isFinite(Date.parse(getPlan().collaborators[0].joinedAt)));
  assert.equal(invitations.get(fixture.id).status, 'accepted');
  assert.ok(Number.isFinite(Date.parse(invitations.get(fixture.id).acceptedAt)));
  assert.equal(JSON.stringify(res.payload).includes(fixture.token), false);
  assert.equal(JSON.stringify(res.payload).includes(fixture.invitation.tokenHash), false);
});

test('wrong authenticated UID cannot accept an invitation', async () => {
  const fixture = createInvitationFixture();
  const { deps, getPlan, invitations } = createDependencies({ initialInvitations: [fixture] });

  await assert.rejects(
    () =>
      acceptPlanInvitation(
        createTokenRequest(fixture.token, { uid: 'someone-else', email: 'riya@example.com' }),
        createResponse(),
        deps
      ),
    (err) => err instanceof AppError && err.statusCode === 403 && err.code === 'INVITATION_FORBIDDEN'
  );
  assert.deepEqual(getPlan().collaboratorIds, []);
  assert.equal(invitations.get(fixture.id).status, 'pending');
});

test('wrong authenticated email cannot accept an invitation', async () => {
  const fixture = createInvitationFixture();
  const { deps, getPlan, invitations } = createDependencies({ initialInvitations: [fixture] });

  await assert.rejects(
    () =>
      acceptPlanInvitation(
        createTokenRequest(fixture.token, { uid: 'user-2', email: 'other@example.com' }),
        createResponse(),
        deps
      ),
    (err) => err instanceof AppError && err.statusCode === 403 && err.code === 'INVITATION_FORBIDDEN'
  );
  assert.deepEqual(getPlan().collaboratorIds, []);
  assert.equal(invitations.get(fixture.id).status, 'pending');
});

test('expired invitation cannot be previewed or accepted', async () => {
  const fixture = createInvitationFixture({
    overrides: { expiresAt: new Date(Date.now() - 1000).toISOString() },
  });
  const { deps, invitations, getPlan } = createDependencies({ initialInvitations: [fixture] });

  await assert.rejects(
    () =>
      acceptPlanInvitation(createTokenRequest(fixture.token), createResponse(), deps),
    (err) => err instanceof AppError && err.statusCode === 410 && err.code === 'INVITATION_EXPIRED'
  );
  assert.deepEqual(getPlan().collaboratorIds, []);
  assert.equal(invitations.get(fixture.id).status, 'pending');
});

test('declined, cancelled, and failed invitations cannot be accepted', async (t) => {
  const cases = [
    ['declined', 'INVITATION_DECLINED'],
    ['cancelled', 'INVITATION_CANCELLED'],
    ['failed', 'INVITATION_FAILED'],
  ];
  for (const [status, code] of cases) {
    await t.test(status, async () => {
      const fixture = createInvitationFixture({ overrides: { status } });
      const { deps, invitations, getPlan } = createDependencies({ initialInvitations: [fixture] });

      await assert.rejects(
        () =>
          acceptPlanInvitation(createTokenRequest(fixture.token), createResponse(), deps),
        (err) => err instanceof AppError && err.statusCode === 410 && err.code === code
      );
      assert.deepEqual(getPlan().collaboratorIds, []);
      assert.equal(invitations.get(fixture.id).status, status);
    });
  }
});

test('duplicate invitation acceptance is idempotent and does not duplicate collaborators', async () => {
  const fixture = createInvitationFixture();
  const { deps, getPlan } = createDependencies({ initialInvitations: [fixture] });

  await acceptPlanInvitation(createTokenRequest(fixture.token), createResponse(), deps);
  const secondResponse = createResponse();
  await acceptPlanInvitation(createTokenRequest(fixture.token), secondResponse, deps);

  assert.equal(secondResponse.payload.success, true);
  assert.deepEqual(getPlan().collaboratorIds, ['user-2']);
  assert.equal(getPlan().collaborators.filter((collaborator) => collaborator.uid === 'user-2').length, 1);
});

test('missing shared plan prevents invitation acceptance', async () => {
  const fixture = createInvitationFixture();
  const { deps, invitations } = createDependencies({
    initialInvitations: [fixture],
    planMissing: true,
  });

  await assert.rejects(
    () =>
      acceptPlanInvitation(createTokenRequest(fixture.token), createResponse(), deps),
    (err) => err instanceof AppError && err.statusCode === 404 && err.code === 'NOT_FOUND'
  );
  assert.equal(invitations.get(fixture.id).status, 'pending');
});

test('accepting when already a collaborator marks invitation accepted without adding duplicates', async () => {
  const fixture = createInvitationFixture();
  const { deps, invitations, getPlan } = createDependencies({
    plan: {
      ...INITIAL_PLAN,
      collaboratorIds: ['user-2'],
      collaborators: [
        { uid: 'user-2', email: 'riya@example.com', name: 'Riya', joinedAt: '2026-12-01' },
      ],
    },
    initialInvitations: [fixture],
  });

  await acceptPlanInvitation(createTokenRequest(fixture.token), createResponse(), deps);

  assert.deepEqual(getPlan().collaboratorIds, ['user-2']);
  assert.equal(getPlan().collaborators.length, 1);
  assert.equal(invitations.get(fixture.id).status, 'accepted');
});

test('pending invitation preview returns only safe summary fields', async () => {
  const fixture = createInvitationFixture();
  const { deps } = createDependencies({ initialInvitations: [fixture] });
  const res = createResponse();

  await previewPlanInvitation(createTokenRequest(fixture.token), res, deps);

  assert.deepEqual(res.payload.data, {
    invitationId: fixture.id,
    planId: 'plan-1',
    planTitle: 'Ananya birthday',
    occasion: 'Birthday',
    invitedByName: 'Jiya',
    expiresAt: fixture.invitation.expiresAt,
  });
  assert.equal(JSON.stringify(res.payload).includes(fixture.token), false);
  assert.equal(JSON.stringify(res.payload).includes(fixture.invitation.tokenHash), false);
});

test('unauthorized user cannot retrieve pending invitation details', async () => {
  const { deps } = createDependencies();

  await assert.rejects(
    () =>
      getPlanInvitations(
        { params: { id: 'plan-1' }, user: { uid: 'not-owner' } },
        createResponse(),
        deps
      ),
    (err) => err instanceof AppError && err.statusCode === 403 && err.code === 'FORBIDDEN'
  );
});

test('declining an invitation only works for its intended recipient', async () => {
  const fixture = createInvitationFixture();
  const { deps, invitations } = createDependencies({ initialInvitations: [fixture] });

  await assert.rejects(
    () =>
      declinePlanInvitation(
        createTokenRequest(fixture.token, { uid: 'someone-else', email: 'riya@example.com' }),
        createResponse(),
        deps
      ),
    (err) => err instanceof AppError && err.statusCode === 403 && err.code === 'INVITATION_FORBIDDEN'
  );
  assert.equal(invitations.get(fixture.id).status, 'pending');

  const declineResponse = createResponse();
  await declinePlanInvitation(createTokenRequest(fixture.token), declineResponse, deps);
  assert.equal(declineResponse.payload.data.status, 'declined');
  assert.equal(invitations.get(fixture.id).status, 'declined');
});

test('pending invitations are returned only to the plan owner and omit token hashes', async () => {
  const fixture = createInvitationFixture();
  const { deps } = createDependencies({ initialInvitations: [fixture] });
  const res = createResponse();

  await getPlanInvitations({ params: { id: 'plan-1' }, user: { uid: 'owner-1' } }, res, deps);

  assert.equal(res.payload.data.length, 1);
  assert.equal(res.payload.data[0].inviteeEmail, 'riya@example.com');
  assert.equal('tokenHash' in res.payload.data[0], false);
});

test('pending invitation listing excludes declined, failed, and expired invitations', async () => {
  const pending = createInvitationFixture();
  const declined = createInvitationFixture({
    token: Buffer.alloc(32, 8).toString('base64url'),
    id: 'declined-invitation',
    overrides: { status: 'declined' },
  });
  const failed = createInvitationFixture({
    token: Buffer.alloc(32, 9).toString('base64url'),
    id: 'failed-invitation',
    overrides: { status: 'failed', emailStatus: 'failed' },
  });
  const expired = createInvitationFixture({
    token: Buffer.alloc(32, 10).toString('base64url'),
    id: 'expired-invitation',
    overrides: { expiresAt: new Date(Date.now() - 1000).toISOString() },
  });
  const { deps } = createDependencies({
    initialInvitations: [pending, declined, failed, expired],
  });
  const res = createResponse();

  await getPlanInvitations({ params: { id: 'plan-1' }, user: { uid: 'owner-1' } }, res, deps);

  assert.deepEqual(res.payload.data.map((invitation) => invitation.id), [pending.id]);
});