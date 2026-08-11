require('dotenv').config();
const app = require('./app');
const { initDb } = require('./db/pool');
const { initQueue } = require('./services/queue');
const { startReminderCron } = require('./jobs/reminderCron');

const PORT = process.env.PORT || 3001;

async function startServer() {
  console.log('[Server] Starting Cadence backend orchestrator...');

  // Initialize DB schema
  await initDb();

  // Initialize RabbitMQ Queue
  await initQueue();

  // Start Reminder Cron Job
  startReminderCron();

  app.listen(PORT, () => {
    console.log(`[Server] Cadence backend listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
