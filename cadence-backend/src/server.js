require('dotenv').config();
const app = require('./app');
const { runMigrations } = require('./db/migrate');
const { initQueue } = require('./services/queue');
const { startReminderCron } = require('./jobs/reminderCron');
const { startJiraSyncCron } = require('./jobs/jiraSyncCron');
const { validateSecrets } = require('./config/validateSecrets');

const PORT = process.env.PORT || 3001;

async function startServer() {
  console.log('[Server] Starting Cadence backend orchestrator...');
  validateSecrets();

  // Apply database migrations before accepting traffic.
  await runMigrations();

  // Initialize RabbitMQ Queue
  await initQueue();

  // Start Reminder Cron Job
  startReminderCron();
  startJiraSyncCron();

  app.listen(PORT, () => {
    console.log(`[Server] Cadence backend listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
