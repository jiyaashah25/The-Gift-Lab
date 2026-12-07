import { getDb } from '../config/firebaseAdmin.js';
import {
  daysBetweenIsoDates,
  getNormalizedIsRecurring,
  getNormalizedReminderOffsets,
  getTodayInKolkata,
  resolveNextOccurrenceDate,
} from '../services/reminders/reminderService.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

function formatOccasionResponse(id, data, todayIst) {
  const isRecurring = getNormalizedIsRecurring(data);
  const reminderOffsets = getNormalizedReminderOffsets(data);
  const nextOccurrenceDate = resolveNextOccurrenceDate(data.occasionDate, isRecurring, todayIst);
  const daysLeft = nextOccurrenceDate ? daysBetweenIsoDates(nextOccurrenceDate, todayIst) : null;

  return {
    id,
    ...data,
    isRecurring,
    reminderOffsets,
    remindDaysBefore:
      typeof data.remindDaysBefore === 'number'
        ? data.remindDaysBefore
        : reminderOffsets.length > 0
          ? Math.max(...reminderOffsets)
          : 7,
    nextOccurrenceDate,
    daysLeft,
  };
}

function buildNormalizedFields(input, existing = null) {
  const merged = { ...(existing || {}), ...input };

  let reminderOffsets;
  if (Array.isArray(input.reminderOffsets)) {
    reminderOffsets = [...new Set(input.reminderOffsets)].sort((a, b) => b - a);
  } else if (typeof input.remindDaysBefore === 'number') {
    reminderOffsets = [input.remindDaysBefore];
  } else if (existing) {
    reminderOffsets = getNormalizedReminderOffsets(existing);
  } else {
    reminderOffsets = [7];
  }

  const remindDaysBefore =
    typeof input.remindDaysBefore === 'number'
      ? input.remindDaysBefore
      : reminderOffsets.length > 0
        ? Math.max(...reminderOffsets)
        : typeof merged.remindDaysBefore === 'number'
          ? merged.remindDaysBefore
          : 7;

  const isRecurring =
    typeof input.isRecurring === 'boolean'
      ? input.isRecurring
      : getNormalizedIsRecurring(merged);

  return {
    reminderOffsets,
    remindDaysBefore,
    isRecurring,
  };
}

export async function getOccasions(req, res) {
  const db = getDb();
  const snap = await db
    .collection('occasions')
    .where('userId', '==', req.user.uid)
    .get();

  const todayIst = getTodayInKolkata();
  const occasions = snap.docs
    .map((doc) => formatOccasionResponse(doc.id, doc.data(), todayIst))
    .sort((a, b) =>
      String(a.nextOccurrenceDate || a.occasionDate || '').localeCompare(
        String(b.nextOccurrenceDate || b.occasionDate || '')
      )
    );
  return sendSuccess(res, occasions);
}

export async function createOccasion(req, res) {
  const db = getDb();
  const now = new Date().toISOString();
  const todayIst = getTodayInKolkata();
  const normalized = buildNormalizedFields(req.validatedBody);

  const payload = {
    userId: req.user.uid,
    ...req.validatedBody,
    ...normalized,
    lastRemindedOn: null,
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection('occasions').add(payload);
  return sendSuccess(res, formatOccasionResponse(ref.id, payload, todayIst), 201);
}

export async function updateOccasion(req, res) {
  const db = getDb();
  const ref = db.collection('occasions').doc(req.params.id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Occasion not found.');
  }
  const existing = snap.data();
  if (existing.userId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to edit this occasion.');
  }

  const normalized = buildNormalizedFields(req.validatedBody, existing);

  await ref.update({
    ...req.validatedBody,
    ...normalized,
    updatedAt: new Date().toISOString(),
  });

  const updated = await ref.get();
  return sendSuccess(res, formatOccasionResponse(updated.id, updated.data(), getTodayInKolkata()));
}

export async function deleteOccasion(req, res) {
  const db = getDb();
  const ref = db.collection('occasions').doc(req.params.id);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new AppError(404, 'NOT_FOUND', 'Occasion not found.');
  }
  if (snap.data().userId !== req.user.uid) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to delete this occasion.');
  }

  await ref.delete();
  return sendSuccess(res, { deletedId: req.params.id });
}
