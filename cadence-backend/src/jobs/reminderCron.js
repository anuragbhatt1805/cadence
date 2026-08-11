const cron = require('node-cron');
const { query } = require('../db/pool');
const { notifyUser } = require('../services/notifier');

function startReminderCron() {
  console.log('[Cron] Initializing task reminder cron job (every 5 minutes)...');

  // Run every 5 minutes: '*/5 * * * *'
  cron.schedule('*/5 * * * *', async () => {
    try {
      await checkAndSendReminders();
    } catch (err) {
      console.error('[Cron] Error running reminder check:', err);
    }
  });
}

async function checkAndSendReminders() {
  const now = new Date();

  // Query pending/in_progress tasks with a due date
  const tasksRes = await query(
    `SELECT * FROM tasks 
     WHERE status != 'done' AND due_date IS NOT NULL`
  );

  for (const task of tasksRes.rows) {
    const dueDate = new Date(task.due_date);
    const diffMs = dueDate.getTime() - now.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    let milestone = null;
    let reminderText = '';

    // Check milestones
    if (diffHours > 0) {
      if (diffHours <= 1.0) {
        milestone = '-1h';
        reminderText = `⏰ *Reminder:* Task "${task.title}" is due in less than 1 hour!`;
      } else if (diffHours <= 4.0 && diffHours > 3.0) {
        milestone = '-4h';
        reminderText = `⏰ *Reminder:* Task "${task.title}" is due in 4 hours.`;
      } else if (diffHours <= 12.0 && diffHours > 11.0) {
        milestone = '-12h';
        reminderText = `⏰ *Reminder:* Task "${task.title}" is due in 12 hours.`;
      } else if (diffHours <= 24.0 && diffHours > 23.0) {
        milestone = '-24h';
        reminderText = `⏰ *Reminder:* Task "${task.title}" is due in 24 hours.`;
      }
    } else {
      // Task is overdue (diffHours <= 0)
      const overdueHours = Math.abs(diffHours);
      // Only fire overdue reminders starting at 1 full hour post-due (avoids misleading "0 hours ago" alert)
      if (overdueHours >= 1.0) {
        milestone = `overdue_${Math.floor(overdueHours)}`;
        reminderText = `⚠️ *Overdue Alert:* Task "${task.title}" was due ${Math.floor(overdueHours)} hour(s) ago!`;
      }
    }

    if (!milestone) continue;

    // Check if reminder was already sent for this exact due_date snapshot
    const dueDateSnapshot = dueDate.toISOString();
    try {
      const insertRes = await query(
        `INSERT INTO task_reminder_log (task_id, milestone_type, due_date_snapshot)
         VALUES ($1, $2, $3)
         ON CONFLICT (task_id, milestone_type, due_date_snapshot) DO NOTHING
         RETURNING id`,
        [task.id, milestone, dueDateSnapshot]
      );

      if (insertRes.rows.length > 0) {
        // Successfully inserted -> send reminder
        console.log(`[Cron] Sending ${milestone} reminder for task ${task.id}`);
        await notifyUser(
          task.user_id,
          'due_reminder',
          {
            task_id: task.id,
            title: task.title,
            due_date: task.due_date,
            milestone,
            text: reminderText,
          },
          task.id
        );
      }
    } catch (err) {
      console.error(`[Cron] Error checking/logging reminder for task ${task.id}:`, err);
    }
  }
}

module.exports = {
  startReminderCron,
  checkAndSendReminders,
};
