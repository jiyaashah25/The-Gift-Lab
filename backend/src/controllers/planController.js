import crypto from 'node:crypto';
import { getAdminAuth, getDb } from '../config/firebaseAdmin.js';
import { sendSharedPlanInvitationEmail } from '../services/email/emailService.js';
import {
  canonicalProductUrlKey,
  getIntimateClassificationStatus,
} from '../services/products/trustedGiftClassifications.js';
import { INTIMATE_CATALOGUE } from '../services/products/intimateCatalogueData.js';

// Reviewed adult products, keyed by canonical merchant URL, so a plan idea cannot smuggle one in by URL alone.
const ADULT_PRODUCT_URL_KEYS = new Set(
  INTIMATE_CATALOGUE.map((product) => canonicalProductUrlKey(product.productUrl)).filter(Boolean)
);

function isAdultPlanIdea(idea) {
  if (!idea) return false;
  if (idea.productId && getIntimateClassificationStatus({ id: idea.productId }) !== 'not-intimate') {
    return true;
  }
  const urlKey = canonicalProductUrlKey(idea.productUrl);
  return Boolean(urlKey && ADULT_PRODUCT_URL_KEYS.has(urlKey));
}
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

// How long an invitation may stay in 'sending' before another invite attempt can take over.
// The email call itself times out after 10 seconds, so a record still 'sending' after this is
// orphaned (for example the server restarted mid-request on a free host). It must not block
// re-inviting until the whole 7 day invitation window ends.
export const INVITATION_SENDING_LEASE_MS = 2 * 60 * 1000;

function isEmailSendInProgress(invitation, nowMs) {
  if (invitation?.status !== 'sending') return false;
  const leaseEnd = Date.parse(invitation.sendingLeaseExpiresAt);
  // Records written before the lease field existed fall back to their creation time.
  const effectiveEnd = Number.isFinite(leaseEnd)
    ? leaseEnd
    : Date.parse(invitation.createdAt) + INVITATION_SENDING_LEASE_MS;
  return Number.isFinite(effectiveEnd) && effectiveEnd > nowMs;
}

function normalizePlan(id, data) {
  return {
    id,
    ...data,
    collaboratorIds: Array.isArray(data?.collaboratorIds) ? data.collaboratorIds : [],
    collaborators: Array.isArray(data?.collaborators) ? data.collaborators : [],
    ideas: Array.isArray(data?.ideas) ? data.ideas : [],
  };
}

function isPlanMember(plan, uid) {
  if (!plan) return false;
  return plan.ownerId === uid || (Array.isArray(plan.collaboratorIds) && plan.collaboratorIds.includes(uid));
}

/**
 * Shapes a plan for API responses. The legacy inviteCode is never returned: it was a reusable
 * join credential that bypassed owner approval. Collaboration goes through email invitations only.
 */
function presentPlan(id, data) {
  const plan = normalizePlan(id, data);
  const { inviteCode: _legacyInviteCode, ...publicPlan } = plan;
  return publicPlan;
}

export async function getPlans(req, res) {
  const db = getDb();
  const [ownedSnap, collabSnap] = await Promise.all([
    db.collection('sharedPlans').where('ownerId', '==', req.user.uid).get(),
    db.collection('sharedPlans').where('collaboratorIds', 'array-contains', req.user.uid).get(),
  ]);

  const map = new Map();
  for (const doc of [...ownedSnap.docs, ...collabSnap.docs]) {
    map.set(doc.id, presentPlan(doc.id, doc.data()));
  }

  const plans = Array.from(map.values()).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );

  return sendSuccess(res, plans);
}

export async function createPlan(req, res) {
  const db = getDb();
  const now = new Date().toISOString();

  const payload = {
    ...req.validatedBody,
    ownerId: req.user.uid,
    ownerEmail: req.user.email,
    ownerName: req.user.name || req.user.email,
    collaboratorIds: [],
    collaborators: [],
    ideas: [],
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection('sharedPlans').add(payload);
  return sendSuccess(res, presentPlan(ref.id, payload), 201);
}

export async function getPlanById(req, res) {
  const db = getDb();
  const snap = await db.collection('sharedPlans').doc(req.params.id).get();
  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Shared gift plan not found.');
  }

  const plan = snap.data();
  if (!isPlanMember(plan, req.user.uid)) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view this gift plan.');
  }

  return sendSuccess(res, presentPlan(snap.id, plan));
}

export async function updatePlan(req, res) {
  if (req.validatedBody.collaboratorEmail) {
    throw new AppError(
      400,
      'INVITATION_ENDPOINT_REQUIRED',
      'Create collaborator invitations through POST /api/plans/:id/invitations.'
    );
  }

  const db = getDb();
  const ref = db.collection('sharedPlans').doc(req.params.id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Shared gift plan not found.');
  }

  const plan = snap.data();
  if (!isPlanMember(plan, req.user.uid)) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to modify this gift plan.');
  }

  const body = req.validatedBody;
  // Adult items never go onto shared plans, which collaborators can see.
  if (isAdultPlanIdea(body.newIdea)) {
    throw new AppError(400, 'ADULT_ITEM_NOT_ALLOWED', 'Adult items cannot be added to shared plans.');
  }
  const now = new Date().toISOString();
  const updates = { updatedAt: now };

  if (body.title !== undefined) updates.title = body.title;
  if (body.recipientName !== undefined) updates.recipientName = body.recipientName;
  if (body.occasion !== undefined) updates.occasion = body.occasion;
  if (body.targetDate !== undefined) updates.targetDate = body.targetDate;
  if (body.budgetLimit !== undefined) updates.budgetLimit = body.budgetLimit;
  if (body.description !== undefined) updates.description = body.description;

  let ideas = Array.isArray(plan.ideas) ? [...plan.ideas] : [];

  if (body.newIdea) {
    ideas.push({
      id: crypto.randomUUID(),
      ...body.newIdea,
      addedByUid: req.user.uid,
      addedByName: req.user.name || req.user.email,
      picked: false,
      createdAt: now,
    });
    updates.ideas = ideas;
  }

  if (body.toggleIdeaId) {
    ideas = ideas.map((idea) =>
      idea.id === body.toggleIdeaId ? { ...idea, picked: !idea.picked } : idea
    );
    updates.ideas = ideas;
  }

  if (body.removeIdeaId) {
    ideas = ideas.filter((idea) => idea.id !== body.removeIdeaId);
    updates.ideas = ideas;
  }

  await ref.update(updates);
  const updatedSnap = await ref.get();
  return sendSuccess(res, presentPlan(updatedSnap.id, updatedSnap.data()));
}

// One response for every outcome that depends on whether an account exists, so the API cannot be used
// to learn which addresses are registered. Real failures are logged server-side only.
function sendInvitationRequested(res) {
  return sendSuccess(
    res,
    {
      status: 'invitation_requested',
      message: 'If an account exists for this email, an invitation has been sent.',
    },
    202
  );
}

export async function createPlanInvitation(req, res, deps = {}) {
  const db = (deps.getDb || getDb)();
  const getAuth = deps.getAdminAuth || getAdminAuth;
  const planRef = db.collection('sharedPlans').doc(req.params.id);
  const planSnap = await planRef.get();

  if (!planSnap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Shared gift plan not found.');
  }

  const plan = planSnap.data();
  if (plan.ownerId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'Only the plan owner can invite collaborators by email.');
  }

  const inviteeEmail = req.validatedBody.email;
  let invitee;
  try {
    invitee = await getAuth().getUserByEmail(inviteeEmail);
  } catch (err) {
    if (err?.code === 'auth/user-not-found') {
      return sendInvitationRequested(res);
    }
    throw new AppError(
      503,
      'USER_LOOKUP_FAILED',
      'Unable to verify the invited user right now. Please try again later.'
    );
  }

  if (invitee.uid === plan.ownerId) {
    return sendInvitationRequested(res);
  }

  const collaboratorIds = Array.isArray(plan.collaboratorIds) ? plan.collaboratorIds : [];
  const collaborators = Array.isArray(plan.collaborators) ? plan.collaborators : [];
  if (
    collaboratorIds.includes(invitee.uid) ||
    collaborators.some(
      (collaborator) =>
        collaborator.uid === invitee.uid ||
        String(collaborator.email || '').trim().toLowerCase() === inviteeEmail
    )
  ) {
    return sendInvitationRequested(res);
  }

  const invitationId = crypto
    .createHash('sha256')
    .update(`${req.params.id}:${invitee.uid}`)
    .digest('hex');
  const invitationRef = db.collection('planInvitations').doc(invitationId);
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const invitation = {
    planId: req.params.id,
    inviteeUid: invitee.uid,
    inviteeEmail,
    invitedByUid: req.user.uid,
    invitedByName: req.user.name || req.user.email,
    status: 'sending',
    emailStatus: 'sending',
    tokenHash,
    createdAt,
    expiresAt,
    sendingLeaseExpiresAt: new Date(now.getTime() + INVITATION_SENDING_LEASE_MS).toISOString(),
  };

  const outcome = await db.runTransaction(async (transaction) => {
    const [currentPlanSnap, existingInvitationSnap] = await Promise.all([
      transaction.get(planRef),
      transaction.get(invitationRef),
    ]);

    if (!currentPlanSnap.exists) {
      throw new AppError(404, 'NOT_FOUND', 'Shared gift plan not found.');
    }
    const currentPlan = currentPlanSnap.data();
    if (currentPlan.ownerId !== req.user.uid) {
      throw new AppError(403, 'FORBIDDEN', 'Only the plan owner can invite collaborators by email.');
    }

    const currentCollaboratorIds = Array.isArray(currentPlan.collaboratorIds)
      ? currentPlan.collaboratorIds
      : [];
    const currentCollaborators = Array.isArray(currentPlan.collaborators)
      ? currentPlan.collaborators
      : [];
    if (
      currentCollaboratorIds.includes(invitee.uid) ||
      currentCollaborators.some(
        (collaborator) =>
          collaborator.uid === invitee.uid ||
          String(collaborator.email || '').trim().toLowerCase() === inviteeEmail
      )
    ) {
      return { created: false };
    }

    if (existingInvitationSnap.exists) {
      const existingInvitation = existingInvitationSnap.data();
      const isUnexpired =
        Date.parse(existingInvitation.expiresAt) > now.getTime();
      const emailAlreadyAccepted =
        existingInvitation.status === 'pending' &&
        existingInvitation.emailStatus === 'accepted_by_provider' &&
        isUnexpired;
      const emailIsBeingSent = isEmailSendInProgress(existingInvitation, now.getTime());
      if (emailAlreadyAccepted || emailIsBeingSent) {
        return { created: false };
      }
    }

    transaction.set(invitationRef, invitation);
    return { created: true };
  });

  if (!outcome.created) {
    return sendInvitationRequested(res);
  }

  const sendInvitationEmail = deps.sendSharedPlanInvitationEmailFn || sendSharedPlanInvitationEmail;
  let emailResult;
  try {
    emailResult = await sendInvitationEmail({
      toEmail: inviteeEmail,
      toName: invitee.displayName || invitee.email || '',
      inviterName: req.user.name || req.user.email,
      plan: {
        title: plan.title,
        occasion: plan.occasion,
      },
      token: rawToken,
      expiresAt,
    });
  } catch (err) {
    const failureCode =
      typeof err?.code === 'string' && /^[A-Z0-9_.-]{1,80}$/i.test(err.code)
        ? err.code
        : 'EMAIL_SEND_FAILED';
    const providerStatus = Number.isInteger(err?.details?.providerStatus)
      ? err.details.providerStatus
      : undefined;
    const providerCode =
      typeof err?.details?.providerCode === 'string' &&
        /^[A-Z0-9_.-]{1,80}$/i.test(err.details.providerCode)
        ? err.details.providerCode
        : undefined;
    logger.error('[PlanInvitation] Invitation email failed', {
      planId: req.params.id,
      invitationId,
      code: failureCode,
      ...(providerStatus !== undefined ? { providerStatus } : {}),
      ...(providerCode ? { providerCode } : {}),
    });

    try {
      await db.runTransaction(async (transaction) => {
        const currentSnap = await transaction.get(invitationRef);
        if (!currentSnap.exists) return;
        const currentInvitation = currentSnap.data();
        if (currentInvitation.status === 'sending' && currentInvitation.tokenHash === tokenHash) {
          transaction.update(invitationRef, {
            status: 'failed',
            emailStatus: 'failed',
            emailFailedAt: new Date().toISOString(),
            emailFailureCode: failureCode,
            ...(providerStatus !== undefined ? { emailProviderStatus: providerStatus } : {}),
            ...(providerCode ? { emailProviderCode: providerCode } : {}),
          });
        }
      });
    } catch (cleanupError) {
      const cleanupCode =
        typeof cleanupError?.code === 'string' ? cleanupError.code : 'FIRESTORE_UPDATE_FAILED';
      logger.error('[PlanInvitation] Failed to record invitation email failure', {
        planId: req.params.id,
        invitationId,
        code: cleanupCode,
      });
    }

    // The failure is recorded on the invitation (status 'failed'), so resubmitting the same address
    // retries it. The caller gets the generic response, as for every other outcome.
    return sendInvitationRequested(res);
  }

  const emailAcceptedAt = new Date().toISOString();
  try {
    await db.runTransaction(async (transaction) => {
      const currentSnap = await transaction.get(invitationRef);
      if (!currentSnap.exists) {
        throw new AppError(409, 'INVITATION_STATE_CHANGED', 'Invitation state changed while sending the email.');
      }
      const currentInvitation = currentSnap.data();
      if (currentInvitation.status !== 'sending' || currentInvitation.tokenHash !== tokenHash) {
        throw new AppError(409, 'INVITATION_STATE_CHANGED', 'Invitation state changed while sending the email.');
      }
      transaction.update(invitationRef, {
        status: 'pending',
        emailStatus: 'accepted_by_provider',
        emailAcceptedAt,
        emailMessageId: emailResult?.messageId || null,
      });
    });
  } catch (err) {
    const failureCode =
      typeof err?.code === 'string' && /^[A-Z0-9_.-]{1,80}$/i.test(err.code)
        ? err.code
        : 'FIRESTORE_UPDATE_FAILED';
    logger.error('[PlanInvitation] Failed to finalize invitation after provider acceptance', {
      planId: req.params.id,
      invitationId,
      code: failureCode,
    });
    throw new AppError(
      503,
      'INVITATION_FINALIZATION_FAILED',
      'The email provider accepted the invitation request, but the invitation could not be finalized. Please wait a couple of minutes and send the invitation again.'
    );
  }

  return sendInvitationRequested(res);
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function findInvitationByToken(db, token) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const snap = await db
    .collection('planInvitations')
    .where('tokenHash', '==', tokenHash)
    .limit(1)
    .get();

  if (snap.empty) {
    throw new AppError(404, 'INVITATION_NOT_FOUND', 'This invitation link is invalid or no longer available.');
  }

  const invitationDoc = snap.docs[0];
  return {
    id: invitationDoc.id,
    ref: invitationDoc.ref || db.collection('planInvitations').doc(invitationDoc.id),
    tokenHash,
    invitation: invitationDoc.data(),
  };
}

function assertInvitationRecipient(invitation, user) {
  if (
    invitation.inviteeUid !== user.uid ||
    normalizeEmail(invitation.inviteeEmail) !== normalizeEmail(user.email)
  ) {
    throw new AppError(403, 'INVITATION_FORBIDDEN', 'This invitation is not addressed to the signed-in account.');
  }
}

function assertPendingInvitation(invitation) {
  if (invitation.status === 'declined') {
    throw new AppError(410, 'INVITATION_DECLINED', 'This invitation has already been declined.');
  }
  if (invitation.status === 'cancelled') {
    throw new AppError(410, 'INVITATION_CANCELLED', 'This invitation has been cancelled.');
  }
  if (invitation.status === 'failed' || invitation.emailStatus === 'failed') {
    throw new AppError(410, 'INVITATION_FAILED', 'This invitation email was not sent successfully.');
  }
  if (invitation.status !== 'pending') {
    throw new AppError(409, 'INVITATION_NOT_PENDING', 'This invitation is not available for acceptance.');
  }

  const expiresAt = Date.parse(invitation.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new AppError(410, 'INVITATION_EXPIRED', 'This invitation has expired.');
  }
}

export async function previewPlanInvitation(req, res, deps = {}) {
  const db = (deps.getDb || getDb)();
  const { id, invitation } = await findInvitationByToken(db, req.validatedBody.token);
  assertInvitationRecipient(invitation, req.user);
  assertPendingInvitation(invitation);

  const planSnap = await db.collection('sharedPlans').doc(invitation.planId).get();
  if (!planSnap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'The shared plan for this invitation no longer exists.');
  }

  const plan = planSnap.data();
  return sendSuccess(res, {
    invitationId: id,
    planId: invitation.planId,
    planTitle: plan.title,
    occasion: plan.occasion || '',
    invitedByName: invitation.invitedByName,
    expiresAt: invitation.expiresAt,
  });
}

export async function acceptPlanInvitation(req, res, deps = {}) {
  const db = (deps.getDb || getDb)();
  const { ref: invitationRef, tokenHash } = await findInvitationByToken(
    db,
    req.validatedBody.token
  );

  const acceptedPlan = await db.runTransaction(async (transaction) => {
    const invitationSnap = await transaction.get(invitationRef);
    if (!invitationSnap.exists) {
      throw new AppError(404, 'INVITATION_NOT_FOUND', 'This invitation link is invalid or no longer available.');
    }

    const invitation = invitationSnap.data();
    assertInvitationRecipient(invitation, req.user);
    if (invitation.tokenHash !== tokenHash) {
      throw new AppError(404, 'INVITATION_NOT_FOUND', 'This invitation link is invalid or no longer available.');
    }

    const currentPlanRef = db.collection('sharedPlans').doc(invitation.planId);
    const planSnap = await transaction.get(currentPlanRef);
    if (!planSnap.exists) {
      throw new AppError(404, 'NOT_FOUND', 'The shared plan for this invitation no longer exists.');
    }
    const plan = planSnap.data();
    const existingIds = Array.isArray(plan.collaboratorIds) ? plan.collaboratorIds : [];
    const alreadyMember = existingIds.includes(req.user.uid);

    if (invitation.status === 'accepted') {
      if (!alreadyMember) {
        throw new AppError(409, 'INVITATION_STATE_INVALID', 'The accepted invitation does not match the plan membership.');
      }
      return presentPlan(planSnap.id || invitation.planId, plan);
    }

    assertPendingInvitation(invitation);

    const collaboratorIds = Array.from(new Set([...existingIds, req.user.uid]));
    const currentCollaborators = Array.isArray(plan.collaborators) ? plan.collaborators : [];
    const seenCollaboratorIds = new Set();
    const collaborators = currentCollaborators.filter((collaborator) => {
      if (!collaborator?.uid) return true;
      if (seenCollaboratorIds.has(collaborator.uid)) return false;
      seenCollaboratorIds.add(collaborator.uid);
      return true;
    });
    if (!seenCollaboratorIds.has(req.user.uid)) {
      collaborators.push({
        uid: req.user.uid,
        email: normalizeEmail(req.user.email),
        name: req.user.name || req.user.email,
        joinedAt: new Date().toISOString(),
      });
    }

    const acceptedAt = new Date().toISOString();
    const planUpdates = {
      collaboratorIds,
      collaborators,
      updatedAt: acceptedAt,
    };
    transaction.update(currentPlanRef, planUpdates);
    transaction.update(invitationRef, { status: 'accepted', acceptedAt });

    return presentPlan(planSnap.id || invitation.planId, { ...plan, ...planUpdates });
  });

  return sendSuccess(res, acceptedPlan);
}

export async function declinePlanInvitation(req, res, deps = {}) {
  const db = (deps.getDb || getDb)();
  const { ref: invitationRef, tokenHash } = await findInvitationByToken(db, req.validatedBody.token);

  const result = await db.runTransaction(async (transaction) => {
    const invitationSnap = await transaction.get(invitationRef);
    if (!invitationSnap.exists) {
      throw new AppError(404, 'INVITATION_NOT_FOUND', 'This invitation link is invalid or no longer available.');
    }

    const invitation = invitationSnap.data();
    assertInvitationRecipient(invitation, req.user);
    if (invitation.tokenHash !== tokenHash) {
      throw new AppError(404, 'INVITATION_NOT_FOUND', 'This invitation link is invalid or no longer available.');
    }
    if (invitation.status === 'declined') {
      return { status: 'declined' };
    }
    assertPendingInvitation(invitation);

    const declinedAt = new Date().toISOString();
    transaction.update(invitationRef, { status: 'declined', declinedAt });
    return { status: 'declined' };
  });

  return sendSuccess(res, result);
}

export async function getPlanInvitations(req, res, deps = {}) {
  const db = (deps.getDb || getDb)();
  const planRef = db.collection('sharedPlans').doc(req.params.id);
  const planSnap = await planRef.get();
  if (!planSnap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Shared gift plan not found.');
  }
  if (planSnap.data().ownerId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'Only the plan owner can view pending invitations.');
  }

  const invitationsSnap = await db.collection('planInvitations').where('planId', '==', req.params.id).get();
  const now = Date.now();
  const invitations = invitationsSnap.docs
    .filter((doc) => {
      const invitation = doc.data();
      return (
        invitation.status === 'pending' &&
        invitation.emailStatus === 'accepted_by_provider' &&
        Date.parse(invitation.expiresAt) > now
      );
    })
    .map((doc) => {
      const invitation = doc.data();
      return {
        id: doc.id,
        planId: invitation.planId,
        inviteeEmail: invitation.inviteeEmail,
        invitedByName: invitation.invitedByName,
        status: invitation.status,
        createdAt: invitation.createdAt,
        expiresAt: invitation.expiresAt,
      };
    });

  return sendSuccess(res, invitations);
}

export async function deletePlan(req, res) {
  const db = getDb();
  const ref = db.collection('sharedPlans').doc(req.params.id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Shared gift plan not found.');
  }
  if (snap.data().ownerId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'Only the plan owner can delete this gift plan.');
  }

  await ref.delete();
  return sendSuccess(res, { deletedId: req.params.id });
}