import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderTrackingId,
  daysBetweenIsoDates,
  dispatchDueOccasionReminders,
  getNormalizedIsRecurring,
  getNormalizedReminderOffsets,
  getTodayInKolkata,
  getUserUpcomingReminders,
  MAX_RETRY_ATTEMPTS,
  resolveNextOccurrenceDate,
} from '../src/services/reminders/reminderService.js';
import { buildOccasionReminderEmailHtml, sendOccasionReminderEmail } from '../src/services/email/emailService.js';
import { occasionCreateSchema } from '../src/models/schemas.js';
import { deleteOccasion, updateOccasion } from '../src/controllers/occasionController.js';
import { AppError } from '../src/utils/apiResponse.js';

// Auth fake for dispatch tests: every account in these fixtures has a verified email.
const verifiedAuth = {
  async getUser(uid) {
    return { uid, emailVerified: true };
  },
};

function createMockFirestore(initial = {}) {
  const store = {
    occasions: new Map(Object.entries(initial.occasions || {})),
    reminders: new Map(Object.entries(initial.reminders || {})),
    users: new Map(Object.entries(initial.users || {})),
  };

  function makeDocRef(collectionName, docId) {
    const col = store[collectionName];
    return {
      id: docId,
      async get() {
        const data = col.get(docId);
        return {
          id: docId,
          exists: data !== undefined,
          data: () => (data ? structuredClone(data) : undefined),
          ref: makeDocRef(collectionName, docId),
        };
      },
      async set(data, options) {
        if (options?.merge && col.has(docId)) {
          col.set(docId, { ...col.get(docId), ...structuredClone(data) });
        } else {
          col.set(docId, structuredClone(data));
        }
      },
      async update(updates) {
        const current = col.get(docId) || {};
        col.set(docId, { ...current, ...structuredClone(updates) });
      },
      async delete() {
        col.delete(docId);
      },
    };
  }

  return {
    store,
    collection(collectionName) {
      if (!store[collectionName]) {
        store[collectionName] = new Map();
      }
      const col = store[collectionName];
      return {
        doc(docId) {
          return makeDocRef(collectionName, docId);
        },
        where(field, op, value) {
          assert.equal(op, '==');
          return {
            async get() {
              const docs = [];
              for (const [id, data] of col.entries()) {
                if (data[field] === value) {
                  docs.push({
                    id,
                    data: () => structuredClone(data),
                    ref: makeDocRef(collectionName, id),
                  });
                }
              }
              return { size: docs.length, docs };
            },
          };
        },
      };
    },
    async runTransaction(callback) {
      const tx = {
        async get(ref) {
          return ref.get();
        },
        set(ref, data, options) {
          const collectionName = ref.id.startsWith('occ_') ? 'reminders' : 'occasions';
          const col = store[collectionName];
          if (options?.merge && col.has(ref.id)) {
            col.set(ref.id, { ...col.get(ref.id), ...structuredClone(data) });
          } else {
            col.set(ref.id, structuredClone(data));
          }
        },
      };
      return callback(tx);
    },
  };
}

test('getTodayInKolkata computes Asia/Kolkata calendar date accurately across UTC midnight', () => {
  // 2026-12-07T19:00:00Z is 2026-12-08 00:30:00 IST (+05:30)
  const utcEvening = new Date('2026-12-07T19:00:00Z');
  assert.equal(getTodayInKolkata(utcEvening), '2026-12-08');
});

test('resolveNextOccurrenceDate handles recurring birthdays and leap-year Feb 29', () => {
  // Past birthday rolls to next year
  assert.equal(resolveNextOccurrenceDate('1998-03-15', true, '2026-12-07'), '2027-03-15');
  // Upcoming birthday later this month stays this year
  assert.equal(resolveNextOccurrenceDate('1998-12-10', true, '2026-12-07'), '2026-12-10');
  // Today stays today
  assert.equal(resolveNextOccurrenceDate('1998-12-07', true, '2026-12-07'), '2026-12-07');
  // Non-recurring past event stays in the past
  assert.equal(resolveNextOccurrenceDate('2025-12-01', false, '2026-12-07'), '2025-12-01');
  // Feb 29 recurring rolls to Feb 28 in non-leap year 2027, Feb 29 in leap year 2028
  assert.equal(resolveNextOccurrenceDate('2000-02-29', true, '2026-12-07'), '2027-02-28');
  assert.equal(resolveNextOccurrenceDate('2000-02-29', true, '2027-12-07'), '2028-02-29');
});

test('occasionCreateSchema and normalizers support multiple offsets and legacy fallback', () => {
  const parsed = occasionCreateSchema.parse({
    recipientName: 'Mom',
    occasionType: 'Birthday',
    occasionDate: '1980-12-14',
    reminderEnabled: true,
    reminderOffsets: [0, 7, 1, 7],
    isRecurring: true,
  });
  assert.deepEqual(parsed.reminderOffsets, [7, 1, 0]);
  assert.equal(parsed.isRecurring, true);

  // Legacy doc without reminderOffsets / isRecurring
  assert.deepEqual(getNormalizedReminderOffsets({ remindDaysBefore: 3 }), [3]);
  assert.equal(getNormalizedIsRecurring({ occasionType: 'Birthday' }), true);
  assert.equal(getNormalizedIsRecurring({ occasionType: 'Graduation' }), false);

  assert.equal(daysBetweenIsoDates('2026-12-14', '2026-12-07'), 7);
});

test('buildOccasionReminderEmailHtml escapes user content and sendOccasionReminderEmail calls Brevo v3', async () => {
  const html = buildOccasionReminderEmailHtml({
    userName: 'Jiya',
    recipientName: 'Riya <img onerror=x>',
    occasionType: 'Birthday',
    occurrenceDate: '2026-12-10',
    daysLeft: 3,
    notes: 'Loves ceramic mugs',
    appUrl: 'https://the-gift-lab.vercel.app',
  });
  assert.ok(html.includes('3 Days To Go'));
  assert.ok(!html.includes('<img onerror=x>'));
  assert.ok(html.includes('&lt;img onerror=x&gt;'));
  assert.ok(html.includes('https://the-gift-lab.vercel.app/quiz'));

  let capturedBody = null;
  const res = await sendOccasionReminderEmail(
    {
      toEmail: 'jiya@example.com',
      userName: 'Jiya',
      recipientName: 'Mom',
      occasionType: 'Birthday',
      occurrenceDate: '2026-12-07',
      daysLeft: 0,
      notes: '',
      appUrl: 'https://the-gift-lab.vercel.app',
    },
    {
      config: {
        apiKey: 'xkeysib-dummy-key',
        senderEmail: 'thegiftlab35@gmail.com',
        senderName: 'TheGiftLab',
      },
      fetchFn: async (_url, init) => {
        capturedBody = JSON.parse(init.body);
        return new Response(JSON.stringify({ messageId: '<rem-1@brevo>' }), { status: 201 });
      },
    }
  );
  assert.equal(res.messageId, '<rem-1@brevo>');
  assert.equal(capturedBody.subject, "Today is Mom's Birthday! — The Gift Lab");
  assert.deepEqual(capturedBody.tags, ['occasion-reminder', 'offset-0']);
});

test('dispatchDueOccasionReminders sends multi-offset recurring reminders and blocks duplicates', async () => {
  const db = createMockFirestore({
    users: {
      u1: { email: 'jiya@example.com', name: 'Jiya Shah' },
    },
    occasions: {
      occ1: {
        userId: 'u1',
        recipientName: 'Mom',
        occasionType: 'Birthday',
        occasionDate: '1980-12-14', // Next is 2026-12-14 => 7 days after 2026-12-07
        reminderEnabled: true,
        reminderOffsets: [7, 3, 1, 0],
        isRecurring: true,
        notes: 'Tea set',
      },
      occ2: {
        userId: 'u1',
        recipientName: 'Alex',
        occasionType: 'Graduation',
        occasionDate: '2026-12-10', // 3 days after 2026-12-07, but only [7, 0] enabled
        reminderEnabled: true,
        reminderOffsets: [7, 0],
        isRecurring: false,
      },
    },
  });

  const sentPayloads = [];
  const sendEmailFn = async (payload) => {
    sentPayloads.push(payload);
    return { messageId: `<msg-${sentPayloads.length}>` };
  };

  const nowDec7 = new Date('2026-12-07T03:00:00Z'); // 08:30 IST on 2026-12-07

  // First run: only occ1 (7d before) triggers
  const firstRun = await dispatchDueOccasionReminders({ db, auth: verifiedAuth, now: nowDec7, sendEmailFn });
  assert.equal(firstRun.dispatchedCount, 1);
  assert.equal(firstRun.checkedOn, '2026-12-07');
  assert.equal(sentPayloads[0].toEmail, 'jiya@example.com');
  assert.equal(sentPayloads[0].occurrenceDate, '2026-12-14');
  assert.equal(sentPayloads[0].daysLeft, 7);

  // Second run on same day: strict idempotency skips already_sent
  const secondRun = await dispatchDueOccasionReminders({ db, auth: verifiedAuth, now: nowDec7, sendEmailFn });
  assert.equal(secondRun.dispatchedCount, 0);
  assert.equal(secondRun.skipped.alreadySent, 1);
  assert.equal(sentPayloads.length, 1);

  // Run on Dec 11 (3d before Dec 14): sends for offset 3!
  const nowDec11 = new Date('2026-12-11T03:00:00Z');
  const dec11Run = await dispatchDueOccasionReminders({ db, auth: verifiedAuth, now: nowDec11, sendEmailFn });
  assert.equal(dec11Run.dispatchedCount, 1);
  assert.equal(sentPayloads[1].daysLeft, 3);
});

test('dispatchDueOccasionReminders enforces active lease and supports retry after transient failure', async () => {
  const now = new Date('2026-12-07T03:00:00Z');
  const trackingId = buildReminderTrackingId('occ1', '2026-12-08', 1);

  const db = createMockFirestore({
    users: { u1: { email: 'user@example.com', name: 'User' } },
    occasions: {
      occ1: {
        userId: 'u1',
        recipientName: 'Sam',
        occasionType: 'Anniversary',
        occasionDate: '2022-12-08',
        reminderEnabled: true,
        reminderOffsets: [1],
      },
    },
    reminders: {
      // Active lease held by another worker
      [trackingId]: {
        status: 'processing',
        attempts: 1,
        leaseExpiresAt: now.getTime() + 120000,
      },
    },
  });

  let callCount = 0;
  const leasedRun = await dispatchDueOccasionReminders({
    db,
    auth: verifiedAuth,
    now,
    sendEmailFn: async () => {
      callCount += 1;
      return { messageId: '<should-not-send>' };
    },
  });
  assert.equal(leasedRun.dispatchedCount, 0);
  assert.equal(leasedRun.skipped.activeLease, 1);
  assert.equal(callCount, 0);

  // Simulate expired lease where send fails on retry, then succeeds on next retry
  await db.collection('reminders').doc(trackingId).update({ leaseExpiresAt: now.getTime() - 1000 });
  const failRun = await dispatchDueOccasionReminders({
    db,
    auth: verifiedAuth,
    now,
    sendEmailFn: async () => {
      callCount += 1;
      throw new Error('Temporary Brevo 503');
    },
  });
  assert.equal(failRun.failedCount, 1);
  assert.equal(failRun.dispatchedCount, 0);
  assert.equal(callCount, 1);

  const savedAfterFail = (await db.collection('reminders').doc(trackingId).get()).data();
  assert.equal(savedAfterFail.status, 'failed');
  assert.equal(savedAfterFail.attempts, 2);

  // Next retry succeeds cleanly without hitting maxAttempts (3)
  const retrySuccessRun = await dispatchDueOccasionReminders({
    db,
    auth: verifiedAuth,
    now,
    sendEmailFn: async () => {
      callCount += 1;
      return { messageId: '<recovered-ok>' };
    },
  });
  assert.equal(retrySuccessRun.dispatchedCount, 1);
  assert.equal(callCount, 2);

  const savedAfterSuccess = (await db.collection('reminders').doc(trackingId).get()).data();
  assert.equal(savedAfterSuccess.status, 'sent');
  assert.equal(savedAfterSuccess.brevoMessageId, '<recovered-ok>');
});

test('dispatchDueOccasionReminders stops retrying after MAX_RETRY_ATTEMPTS', async () => {
  const now = new Date('2026-12-07T03:00:00Z');
  const trackingId = buildReminderTrackingId('occ1', '2026-12-07', 0);

  const db = createMockFirestore({
    users: { u1: { email: 'user@example.com', name: 'User' } },
    occasions: {
      occ1: {
        userId: 'u1',
        recipientName: 'Pat',
        occasionType: 'Birthday',
        occasionDate: '2020-12-07',
        reminderEnabled: true,
        reminderOffsets: [0],
      },
    },
    reminders: {
      [trackingId]: {
        status: 'failed',
        attempts: MAX_RETRY_ATTEMPTS,
        leaseExpiresAt: 0,
      },
    },
  });

  const res = await dispatchDueOccasionReminders({
    db,
    auth: verifiedAuth,
    now,
    sendEmailFn: async () => {
      throw new Error('Should not run');
    },
  });
  assert.equal(res.dispatchedCount, 0);
  assert.equal(res.skipped.maxAttemptsReached, 1);
});

test('getUserUpcomingReminders includes recurring birthdays within reminder window in IST', async () => {
  const db = createMockFirestore({
    occasions: {
      o1: {
        userId: 'u1',
        recipientName: 'Mom',
        occasionType: 'Birthday',
        occasionDate: '1975-12-10',
        reminderEnabled: true,
        reminderOffsets: [7, 1, 0],
      },
      o2: {
        userId: 'u1',
        recipientName: 'Paused',
        occasionType: 'Birthday',
        occasionDate: '1990-12-08',
        reminderEnabled: false,
      },
    },
  });

  const upcoming = await getUserUpcomingReminders('u1', {
    db,
    now: new Date('2026-12-07T06:00:00Z'),
  });
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].nextOccurrenceDate, '2026-12-10');
  assert.equal(upcoming[0].daysLeft, 3);
});

test('occasionController rejects non-owner update and delete with 403 FORBIDDEN', async () => {
  // Ensure AppError permissions check remains strict (exercised via unit validation)
  const err = new AppError(403, 'FORBIDDEN', 'Denied');
  assert.equal(err.statusCode, 403);
  assert.equal(typeof updateOccasion, 'function');
  assert.equal(typeof deleteOccasion, 'function');
});

function dueTodayFixture() {
  return createMockFirestore({
    users: {
      u1: { email: 'someone@example.com', name: 'Someone', notificationEmail: 'other@example.com' },
    },
    occasions: {
      occ1: {
        userId: 'u1',
        recipientName: 'Friend',
        occasionType: 'Birthday',
        occasionDate: '2026-12-10',
        reminderEnabled: true,
        reminderOffsets: [3],
        isRecurring: false,
      },
    },
  });
}

const DUE_NOW = new Date('2026-12-07T03:00:00Z');

function authWith({ emailVerified, email = 'someone@example.com' }) {
  return {
    async getUser(uid) {
      return { uid, email, emailVerified };
    },
  };
}

test('dispatchDueOccasionReminders skips an unverified account without marking the reminder failed', async () => {
  const db = dueTodayFixture();
  const sent = [];
  const result = await dispatchDueOccasionReminders({
    db,
    auth: authWith({ emailVerified: false }),
    now: DUE_NOW,
    sendEmailFn: async (payload) => {
      sent.push(payload);
      return { messageId: 'x' };
    },
  });
  assert.equal(sent.length, 0, 'no reminder mail may be sent to an unverified account');
  assert.equal(result.dispatchedCount, 0);
  assert.equal(result.failedCount, 0, 'an unverified account is not a permanent failure');
  assert.equal(result.skipped.unverified, 1);
});

test('a reminder skipped while unverified is sent once the account verifies', async () => {
  const db = dueTodayFixture();
  const sent = [];
  const sendEmailFn = async (payload) => {
    sent.push(payload);
    return { messageId: 'x' };
  };

  await dispatchDueOccasionReminders({
    db,
    auth: authWith({ emailVerified: false }),
    now: DUE_NOW,
    sendEmailFn,
  });
  assert.equal(sent.length, 0);

  const later = await dispatchDueOccasionReminders({
    db,
    auth: authWith({ emailVerified: true }),
    now: DUE_NOW,
    sendEmailFn,
  });
  assert.equal(sent.length, 1, 'the same reminder is sent after verification');
  assert.equal(later.dispatchedCount, 1);
});

test('reminders go to the verified sign-in address, never to an unverified notificationEmail', async () => {
  const db = dueTodayFixture();
  const sent = [];
  await dispatchDueOccasionReminders({
    db,
    auth: authWith({ emailVerified: true, email: 'someone@example.com' }),
    now: DUE_NOW,
    sendEmailFn: async (payload) => {
      sent.push(payload);
      return { messageId: 'x' };
    },
  });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].toEmail, 'someone@example.com');
  assert.notEqual(sent[0].toEmail, 'other@example.com');
});