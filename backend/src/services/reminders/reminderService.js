import { getDb } from '../../config/firebaseAdmin.js';

function daysBetweenDates(dateStrA, dateStrB) {
  const a = new Date(`${dateStrA}T00:00:00Z`);
  const b = new Date(`${dateStrB}T00:00:00Z`);
  return Math.round((a.getTime() - b.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Production-safe reminder dispatcher invoked by an external scheduler
 * (e.g. Render Cron Job, GitHub Actions schedule, or cron-job.org)
 * instead of relying on volatile in-memory setTimeout timers.
 */
export async function dispatchDueOccasionReminders() {
  const db = getDb();
  const todayIso = new Date().toISOString().slice(0, 10);

  const snapshot = await db
    .collection('occasions')
    .where('reminderEnabled', '==', true)
    .get();

  const dispatched = [];

  for (const doc of snapshot.docs) {
    const occasion = doc.data();
    if (!occasion.occasionDate) continue;

    // Check this year's or exact upcoming date
    const daysLeft = daysBetweenDates(occasion.occasionDate, todayIso);
    const remindDays = typeof occasion.remindDaysBefore === 'number' ? occasion.remindDaysBefore : 7;

    if (daysLeft >= 0 && daysLeft <= remindDays && occasion.lastRemindedOn !== todayIso) {
      const reminderRecord = {
        occasionId: doc.id,
        userId: occasion.userId,
        recipientName: occasion.recipientName,
        occasionType: occasion.occasionType,
        occasionDate: occasion.occasionDate,
        daysLeft,
        message: `Reminder: ${occasion.recipientName}'s ${occasion.occasionType} is in ${daysLeft === 0 ? 'today' : `${daysLeft} day(s)`} (${occasion.occasionDate}).`,
        createdAt: new Date().toISOString(),
        read: false,
      };

      await db.collection('reminders').add(reminderRecord);
      await doc.ref.update({ lastRemindedOn: todayIso });
      dispatched.push(reminderRecord);
    }
  }

  return {
    checkedCount: snapshot.size,
    dispatchedCount: dispatched.length,
    dispatched,
    checkedOn: todayIso,
  };
}

export async function getUserUpcomingReminders(uid) {
  const db = getDb();
  const todayIso = new Date().toISOString().slice(0, 10);
  const snapshot = await db
    .collection('occasions')
    .where('userId', '==', uid)
    .get();

  const dueSoon = [];
  for (const doc of snapshot.docs) {
    const occ = doc.data();
    const daysLeft = daysBetweenDates(occ.occasionDate, todayIso);
    const windowDays = typeof occ.remindDaysBefore === 'number' ? Math.max(7, occ.remindDaysBefore) : 14;
    if (daysLeft >= 0 && daysLeft <= windowDays) {
      dueSoon.push({
        id: doc.id,
        ...occ,
        daysLeft,
      });
    }
  }

  return dueSoon.sort((a, b) => a.daysLeft - b.daysLeft);
}

