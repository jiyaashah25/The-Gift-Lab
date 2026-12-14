import { randomUUID } from 'node:crypto';
import { getAdminAuth, getDb } from '../../config/firebaseAdmin.js';
import { sendOccasionReminderEmail } from '../email/emailService.js';

export const KOLKATA_TIMEZONE = 'Asia/Kolkata';
export const LEASE_DURATION_MS = 5 * 60 * 1000;
export const MAX_RETRY_ATTEMPTS = 3;

const RECURRING_DEFAULT_TYPES = new Set(['birthday', 'anniversary']);

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayInKolkata(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KOLKATA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function buildYearOccurrence(year, month, day) {
  const clampedDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Computes the next active YYYY-MM-DD occurrence date relative to todayIst.
 * Recurring occasions (such as birthdays) automatically roll forward each year.
 */
export function resolveNextOccurrenceDate(occasionDate, isRecurring, todayIst = getTodayInKolkata()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(occasionDate || ''))) {
    return String(occasionDate || '');
  }
  if (!isRecurring) {
    return occasionDate;
  }

  const [, monthStr, dayStr] = occasionDate.split('-');
  const month = Number(monthStr);
  const day = Number(dayStr);
  const todayYear = Number(todayIst.slice(0, 4));

  const thisYearCandidate = buildYearOccurrence(todayYear, month, day);
  if (thisYearCandidate >= todayIst) {
    return thisYearCandidate;
  }
  return buildYearOccurrence(todayYear + 1, month, day);
}

/**
 * Computes integer day difference (targetIso - baseIso) using UTC midnight on YYYY-MM-DD dates.
 */
export function daysBetweenIsoDates(targetIso, baseIso) {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const baseMs = Date.UTC(by, bm - 1, bd);
  return Math.round((targetMs - baseMs) / (1000 * 60 * 60 * 24));
}

/**
 * Normalizes reminder offsets while keeping full backward compatibility with legacy docs
 * that only stored `remindDaysBefore`.
 */
export function getNormalizedReminderOffsets(occasion) {
  if (Array.isArray(occasion?.reminderOffsets)) {
    const cleaned = occasion.reminderOffsets
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 30);
    return Array.from(new Set(cleaned)).sort((a, b) => b - a);
  }
  if (typeof occasion?.remindDaysBefore === 'number' && Number.isInteger(occasion.remindDaysBefore)) {
    return occasion.remindDaysBefore >= 0 ? [occasion.remindDaysBefore] : [7];
  }
  return [7];
}

/**
 * Normalizes annual recurrence, defaulting Birthdays & Anniversaries to recurring when omitted.
 */
export function getNormalizedIsRecurring(occasion) {
  if (typeof occasion?.isRecurring === 'boolean') {
    return occasion.isRecurring;
  }
  return RECURRING_DEFAULT_TYPES.has(String(occasion?.occasionType || '').trim().toLowerCase());
}

/**
 * Builds deterministic Firestore doc ID for per-occurrence, per-offset deduplication.
 */
export function buildReminderTrackingId(occasionId, occurrenceDate, offsetDays) {
  return `occ_${occasionId}_${occurrenceDate}_d${offsetDays}`;
}

function buildReminderSummaryMessage(occasion, occurrenceDate, daysLeft) {
  if (daysLeft === 0) {
    return `Reminder: ${occasion.recipientName}'s ${occasion.occasionType} is today (${occurrenceDate}).`;
  }
  if (daysLeft === 1) {
    return `Reminder: ${occasion.recipientName}'s ${occasion.occasionType} is tomorrow (${occurrenceDate}).`;
  }
  return `Reminder: ${occasion.recipientName}'s ${occasion.occasionType} is in ${daysLeft} days (${occurrenceDate}).`;
}

async function resolveUserContact(uid, db, auth, userCache) {
  if (userCache.has(uid)) {
    return userCache.get(uid);
  }

  let email = '';
  let name = '';
  let emailVerified = false;

  try {
    const userSnap = await db.collection('users').doc(uid).get();
    if (userSnap.exists) {
      const data = userSnap.data() || {};
      email = String(data.email || data.notificationEmail || '').trim();
      name = String(data.name || '').trim();
    }
  } catch {
    // Fall back to Firebase Auth user lookup below.
  }

  // Reminders are only sent to accounts whose Firebase Auth email is verified. Without this, someone
  // could register another person's address and receive reminder mail for that person's occasions.
  if (auth) {
    try {
      const authRecord = await auth.getUser(uid);
      emailVerified = authRecord?.emailVerified === true;
      if (!email && authRecord?.email) {
        email = String(authRecord.email).trim();
      }
      if (!name && authRecord?.displayName) {
        name = String(authRecord.displayName).trim();
      }
    } catch {
      // Ignore auth lookup errors; caller handles missing email cleanly.
    }
  }

  const resolved = { email, name, emailVerified };
  userCache.set(uid, resolved);
  return resolved;
}

/**
 * Atomically claims a reminder slot with a lease in Firestore so concurrent triggers never double-send
 * and transient failures can be retried up to MAX_RETRY_ATTEMPTS.
 */
async function claimReminderSlot({
  db,
  trackingId,
  occasionId,
  occasion,
  occurrenceDate,
  offsetDays,
  nowMs,
  nowIso,
  leaseDurationMs,
  maxAttempts,
}) {
  const reminderRef = db.collection('reminders').doc(trackingId);
  const claimToken = randomUUID();

  return db.runTransaction(async (tx) => {
    const existingSnap = await tx.get(reminderRef);

    if (existingSnap.exists) {
      const existing = existingSnap.data() || {};
      const attempts = Number(existing.attempts || 0);

      if (existing.status === 'sent') {
        return { claimed: false, reason: 'already_sent', reminderRef };
      }
      if (existing.status === 'processing' && Number(existing.leaseExpiresAt || 0) > nowMs) {
        return { claimed: false, reason: 'active_lease', reminderRef };
      }
      if (existing.status === 'failed' && attempts >= maxAttempts) {
        return { claimed: false, reason: 'max_attempts_reached', reminderRef };
      }

      const nextAttempts = attempts + 1;
      tx.set(
        reminderRef,
        {
          ...existing,
          status: 'processing',
          attempts: nextAttempts,
          claimToken,
          leaseExpiresAt: nowMs + leaseDurationMs,
          lastAttemptAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      return { claimed: true, claimToken, attempts: nextAttempts, reminderRef };
    }

    const record = {
      occasionId,
      userId: occasion.userId,
      recipientName: occasion.recipientName,
      occasionType: occasion.occasionType,
      occasionDate: occasion.occasionDate,
      occurrenceDate,
      offsetDays,
      daysLeft: offsetDays,
      message: buildReminderSummaryMessage(occasion, occurrenceDate, offsetDays),
      status: 'processing',
      attempts: 1,
      claimToken,
      leaseExpiresAt: nowMs + leaseDurationMs,
      lastAttemptAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      read: false,
    };

    tx.set(reminderRef, record);
    return { claimed: true, claimToken, attempts: 1, reminderRef };
  });
}

function sanitizeErrorMessage(err) {
  const msg = err instanceof Error ? err.message : String(err || 'Unknown reminder delivery error');
  return msg.slice(0, 300);
}

/**
 * Production-safe daily reminder dispatcher invoked by GitHub Actions cron or scheduler.
 * Uses Asia/Kolkata calendar math, recurring annual rollovers, Brevo transactional emails,
 * and Firestore transactional claim/lease locking for strict idempotency.
 */
export async function dispatchDueOccasionReminders(options = {}) {
  const db = options.db || getDb();
  const auth = options.auth === undefined ? getAdminAuth() : options.auth;
  const now = options.now instanceof Date ? options.now : new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const todayIst = getTodayInKolkata(now);
  const leaseDurationMs = options.leaseDurationMs ?? LEASE_DURATION_MS;
  const maxAttempts = options.maxAttempts ?? MAX_RETRY_ATTEMPTS;
  const sendEmailFn = options.sendEmailFn || sendOccasionReminderEmail;

  const snapshot = await db
    .collection('occasions')
    .where('reminderEnabled', '==', true)
    .get();

  const userCache = new Map();
  const dispatched = [];
  const failed = [];
  const skipped = {
    alreadySent: 0,
    activeLease: 0,
    maxAttemptsReached: 0,
    notDue: 0,
  };

  for (const doc of snapshot.docs) {
    const occasion = doc.data() || {};
    if (!occasion.occasionDate || !occasion.userId) {
      skipped.notDue += 1;
      continue;
    }

    const isRecurring = getNormalizedIsRecurring(occasion);
    const offsets = getNormalizedReminderOffsets(occasion);
    if (offsets.length === 0) {
      skipped.notDue += 1;
      continue;
    }

    const occurrenceDate = resolveNextOccurrenceDate(occasion.occasionDate, isRecurring, todayIst);
    const daysLeft = daysBetweenIsoDates(occurrenceDate, todayIst);

    if (!offsets.includes(daysLeft)) {
      skipped.notDue += 1;
      continue;
    }

    const trackingId = buildReminderTrackingId(doc.id, occurrenceDate, daysLeft);
    const claim = await claimReminderSlot({
      db,
      trackingId,
      occasionId: doc.id,
      occasion,
      occurrenceDate,
      offsetDays: daysLeft,
      nowMs,
      nowIso,
      leaseDurationMs,
      maxAttempts,
    });

    if (!claim.claimed) {
      if (claim.reason === 'already_sent') skipped.alreadySent += 1;
      else if (claim.reason === 'active_lease') skipped.activeLease += 1;
      else if (claim.reason === 'max_attempts_reached') skipped.maxAttemptsReached += 1;
      continue;
    }

    try {
      const contact = await resolveUserContact(occasion.userId, db, auth, userCache);
      if (!contact.emailVerified) {
        await claim.reminderRef.update({
          status: 'failed',
          attempts: maxAttempts,
          leaseExpiresAt: 0,
          lastError: 'Account email is not verified.',
          updatedAt: new Date().toISOString(),
        });
        failed.push({
          occasionId: doc.id,
          trackingId,
          reason: 'Email not verified',
        });
        continue;
      }
      if (!contact.email) {
        await claim.reminderRef.update({
          status: 'failed',
          attempts: maxAttempts,
          leaseExpiresAt: 0,
          lastError: 'Authenticated user has no registered email address.',
          updatedAt: new Date().toISOString(),
        });
        failed.push({
          occasionId: doc.id,
          trackingId,
          reason: 'Missing user email',
        });
        continue;
      }

      const emailResult = await sendEmailFn({
        toEmail: contact.email,
        userName: contact.name,
        recipientName: occasion.recipientName,
        occasionType: occasion.occasionType,
        occurrenceDate,
        daysLeft,
        notes: occasion.notes || '',
      });

      const sentIso = new Date().toISOString();
      await claim.reminderRef.update({
        status: 'sent',
        recipientEmail: contact.email,
        brevoMessageId: emailResult?.messageId || null,
        sentAt: sentIso,
        leaseExpiresAt: 0,
        lastError: null,
        updatedAt: sentIso,
      });

      await doc.ref.update({ lastRemindedOn: todayIst });

      dispatched.push({
        trackingId,
        occasionId: doc.id,
        userId: occasion.userId,
        recipientName: occasion.recipientName,
        occasionType: occasion.occasionType,
        occurrenceDate,
        daysLeft,
        recipientEmail: contact.email,
        messageId: emailResult?.messageId || null,
      });
    } catch (err) {
      const failedIso = new Date().toISOString();
      const reason = sanitizeErrorMessage(err);
      await claim.reminderRef.update({
        status: 'failed',
        leaseExpiresAt: 0,
        lastError: reason,
        updatedAt: failedIso,
      });
      failed.push({
        occasionId: doc.id,
        trackingId,
        attempts: claim.attempts,
        reason,
      });
    }
  }

  return {
    checkedCount: snapshot.size,
    dispatchedCount: dispatched.length,
    failedCount: failed.length,
    skipped,
    dispatched,
    failed,
    checkedOn: todayIst,
    timezone: KOLKATA_TIMEZONE,
  };
}

/**
 * Returns upcoming occasions for the authenticated user's Dashboard using Asia/Kolkata dates
 * and recurring annual rollover logic.
 */
export async function getUserUpcomingReminders(uid, options = {}) {
  const db = options.db || getDb();
  const now = options.now instanceof Date ? options.now : new Date();
  const todayIst = getTodayInKolkata(now);

  const snapshot = await db
    .collection('occasions')
    .where('userId', '==', uid)
    .get();

  const dueSoon = [];
  for (const doc of snapshot.docs) {
    const occ = doc.data() || {};
    if (occ.reminderEnabled === false || !occ.occasionDate) continue;

    const isRecurring = getNormalizedIsRecurring(occ);
    const reminderOffsets = getNormalizedReminderOffsets(occ);
    const nextOccurrenceDate = resolveNextOccurrenceDate(occ.occasionDate, isRecurring, todayIst);
    const daysLeft = daysBetweenIsoDates(nextOccurrenceDate, todayIst);
    const maxOffset = reminderOffsets.length > 0 ? Math.max(...reminderOffsets) : 7;
    const windowDays = Math.max(7, maxOffset);

    if (daysLeft >= 0 && daysLeft <= windowDays) {
      dueSoon.push({
        id: doc.id,
        ...occ,
        isRecurring,
        reminderOffsets,
        nextOccurrenceDate,
        daysLeft,
      });
    }
  }

  return dueSoon.sort((a, b) => a.daysLeft - b.daysLeft);
}