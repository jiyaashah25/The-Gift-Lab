import { env } from '../config/env.js';
import {
  dispatchDueOccasionReminders,
  getUserUpcomingReminders,
} from '../services/reminders/reminderService.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function runScheduledReminders(req, res) {
  const providedSecret = req.headers['x-cron-secret'] || req.query.secret || '';
  if (!env.reminderCronSecret || providedSecret !== env.reminderCronSecret) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or missing reminder scheduler secret.');
  }

  const result = await dispatchDueOccasionReminders();
  return sendSuccess(res, result);
}

export async function getUpcomingReminders(req, res) {
  const reminders = await getUserUpcomingReminders(req.user.uid);
  return sendSuccess(res, reminders);
}

