import crypto from 'node:crypto';
import { getAdminAuth, getDb } from '../config/firebaseAdmin.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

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

export async function getPlans(req, res) {
  const db = getDb();
  const [ownedSnap, collabSnap] = await Promise.all([
    db.collection('sharedPlans').where('ownerId', '==', req.user.uid).get(),
    db.collection('sharedPlans').where('collaboratorIds', 'array-contains', req.user.uid).get(),
  ]);

  const map = new Map();
  for (const doc of [...ownedSnap.docs, ...collabSnap.docs]) {
    map.set(doc.id, normalizePlan(doc.id, doc.data()));
  }

  const plans = Array.from(map.values()).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );

  return sendSuccess(res, plans);
}

export async function createPlan(req, res) {
  const db = getDb();
  const now = new Date().toISOString();
  const inviteCode = crypto.randomBytes(6).toString('hex');

  const payload = {
    ...req.validatedBody,
    ownerId: req.user.uid,
    ownerEmail: req.user.email,
    ownerName: req.user.name || req.user.email,
    collaboratorIds: [],
    collaborators: [],
    inviteCode,
    ideas: [],
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection('sharedPlans').add(payload);
  return sendSuccess(res, { id: ref.id, ...payload }, 201);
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

  return sendSuccess(res, { id: snap.id, ...plan });
}

export async function updatePlan(req, res) {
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

  if (body.collaboratorEmail) {
    if (plan.ownerId !== req.user.uid) {
      throw new AppError(403, 'FORBIDDEN', 'Only the plan owner can invite collaborators by email.');
    }
    try {
      const targetUser = await getAdminAuth().getUserByEmail(body.collaboratorEmail);
      if (targetUser.uid === plan.ownerId) {
        throw new AppError(400, 'INVALID_INVITE', 'You are already the owner of this plan.');
      }
      const existingIds = new Set(plan.collaboratorIds || []);
      if (!existingIds.has(targetUser.uid)) {
        updates.collaboratorIds = [...existingIds, targetUser.uid];
        updates.collaborators = [
          ...(plan.collaborators || []),
          {
            uid: targetUser.uid,
            email: targetUser.email,
            name: targetUser.displayName || targetUser.email,
            joinedAt: now,
          },
        ];
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        404,
        'USER_NOT_FOUND',
        `No registered user found with email ${body.collaboratorEmail}. You can also share the plan's invite link directly.`
      );
    }
  }

  await ref.update(updates);
  const updatedSnap = await ref.get();
  return sendSuccess(res, { id: updatedSnap.id, ...updatedSnap.data() });
}

export async function joinPlanByInviteCode(req, res) {
  const { inviteCode } = req.params;
  if (!inviteCode || inviteCode.length < 6) {
    throw new AppError(400, 'INVALID_INVITE', 'Invalid invitation code.');
  }

  const db = getDb();
  const snap = await db
    .collection('sharedPlans')
    .where('inviteCode', '==', inviteCode)
    .limit(1)
    .get();

  if (snap.empty) {
    throw new AppError(404, 'NOT_FOUND', 'No gift plan matches this invitation link.');
  }

  const doc = snap.docs[0];
  const plan = doc.data();

  if (!isPlanMember(plan, req.user.uid)) {
    const now = new Date().toISOString();
    const updatedIds = [...(plan.collaboratorIds || []), req.user.uid];
    const updatedCollaborators = [
      ...(plan.collaborators || []),
      {
        uid: req.user.uid,
        email: req.user.email,
        name: req.user.name || req.user.email,
        joinedAt: now,
      },
    ];
    await doc.ref.update({
      collaboratorIds: updatedIds,
      collaborators: updatedCollaborators,
      updatedAt: now,
    });
  }

  const refreshed = await doc.ref.get();
  return sendSuccess(res, normalizePlan(refreshed.id, refreshed.data()));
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

