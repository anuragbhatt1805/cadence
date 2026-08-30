const cron = require('node-cron');
const { query } = require('../db/pool');
const { syncUser } = require('../controllers/jiraController');

function localTime(timezone) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  } catch (_) { return null; }
}

async function runScheduledSyncs() {
  const result = await query(
    `SELECT j.*, u.timezone FROM jira_connections j JOIN users u ON u.id = j.user_id
     WHERE j.sync_enabled = true AND (j.last_synced_at IS NULL OR (j.last_synced_at AT TIME ZONE u.timezone)::date < (CURRENT_TIMESTAMP AT TIME ZONE u.timezone)::date)`
  );
  for (const connection of result.rows) {
    const now = localTime(connection.timezone);
    if (now && now >= connection.sync_time) {
      try { await syncUser(connection.user_id, connection, 'scheduled'); }
      catch (error) { console.error(`[Jira] Scheduled sync failed for ${connection.user_id}:`, error.message); }
    }
  }
}

function startJiraSyncCron() {
  cron.schedule('*/5 * * * *', () => runScheduledSyncs().catch((error) => console.error('[Jira] Scheduler failed:', error.message)));
  console.log('[Jira] Scheduled sync worker started');
}

module.exports = { startJiraSyncCron, runScheduledSyncs };
