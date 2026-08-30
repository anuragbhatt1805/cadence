const axios = require('axios');
const { query } = require('../db/pool');
const { encrypt, decrypt } = require('../util/crypto');

const serviceUrl = () => process.env.JIRA_SERVICE_URL || 'http://cadence-jira-sync:8001';
const authHeaders = () => ({ Authorization: `Bearer ${process.env.INTERNAL_API_SECRET || ''}` });

async function getConnection(req, res) {
  const result = await query('SELECT user_id, site_url, email, jql_filter, sync_enabled, sync_time, allow_comment_push, last_synced_at FROM jira_connections WHERE user_id = $1', [req.user.id]);
  res.json({ connection: result.rows[0] || null });
}

async function saveConnection(req, res) {
  const { site_url, email, api_token, jql_filter, sync_enabled = false, sync_time = '09:00', allow_comment_push = false } = req.body;
  if (!site_url || !email || (!api_token && !req.body.keep_token)) return res.status(400).json({ error: 'site_url, email, and api_token are required' });
  try {
    const existing = await query('SELECT api_token_encrypted FROM jira_connections WHERE user_id = $1', [req.user.id]);
    const encryptedToken = api_token ? encrypt(api_token) : existing.rows[0]?.api_token_encrypted;
    await query(
      `INSERT INTO jira_connections (user_id, site_url, email, api_token_encrypted, jql_filter, sync_enabled, sync_time, allow_comment_push)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (user_id) DO UPDATE SET site_url=EXCLUDED.site_url,email=EXCLUDED.email,api_token_encrypted=EXCLUDED.api_token_encrypted,jql_filter=EXCLUDED.jql_filter,sync_enabled=EXCLUDED.sync_enabled,sync_time=EXCLUDED.sync_time,allow_comment_push=EXCLUDED.allow_comment_push,updated_at=CURRENT_TIMESTAMP`,
      [req.user.id, site_url.replace(/\/$/, ''), email, encryptedToken, jql_filter || null, sync_enabled, sync_time, allow_comment_push]
    );
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function testConnection(req, res) {
  try {
    const response = await axios.post(`${serviceUrl()}/validate`, req.body, { headers: authHeaders(), timeout: 25000 });
    res.json(response.data);
  } catch (error) { res.status(502).json({ valid: false, error: error.response?.data?.error || 'Jira service unavailable' }); }
}

async function projects(req, res) {
  try {
    const response = await axios.post(`${serviceUrl()}/projects`, req.body, { headers: authHeaders(), timeout: 25000 });
    res.json(response.data);
  } catch (error) { res.status(502).json({ error: error.response?.data?.error || 'Jira service unavailable' }); }
}

async function sync(req, res) {
  try {
    const connection = await query('SELECT * FROM jira_connections WHERE user_id = $1', [req.user.id]);
    if (!connection.rows.length) return res.status(400).json({ error: 'Configure Jira before syncing' });
    const result = await syncUser(req.user.id, { ...connection.rows[0], category_id: req.body.category_id }, 'manual', req.body.jql);
    res.json(result);
  } catch (error) {
    res.status(502).json({ error: error.response?.data?.error || error.message || 'Jira sync failed' });
  }
}

async function syncUser(userId, config, runType = 'scheduled', jqlOverride) {
  try {
    const response = await axios.post(`${serviceUrl()}/sync`, {
      site_url: config.site_url, email: config.email, api_token: decrypt(config.api_token_encrypted),
      jql: jqlOverride || config.jql_filter || 'assignee = currentUser() ORDER BY updated DESC',
      updated_since: config.last_synced_at || undefined,
    }, { headers: authHeaders(), timeout: 60000 });
    let imported = 0; let updated = 0;
    for (const issue of response.data.issues || []) {
      const fields = issue.fields || {};
      const existing = await query('SELECT id FROM tasks WHERE user_id = $1 AND jira_issue_key = $2', [userId, issue.key]);
      const status = String(fields.status?.name || '').toLowerCase();
      const cadenceStatus = status.includes('done') || status.includes('complete') ? 'done' : status.includes('progress') ? 'in_progress' : status.includes('block') ? 'blocked' : 'pending';
      if (existing.rows.length) {
        await query('UPDATE tasks SET title=$1, content=$2, due_date=$3, status=$4, updated_at=CURRENT_TIMESTAMP WHERE id=$5 AND user_id=$6', [fields.summary || issue.key, typeof fields.description === 'string' ? fields.description : null, fields.duedate || null, cadenceStatus, existing.rows[0].id, userId]);
        updated += 1;
      } else {
        await query('INSERT INTO tasks (user_id, category_id, title, content, due_date, status, source, jira_issue_key) VALUES ($1,$2,$3,$4,$5,$6,\'jira\',$7)', [userId, config.category_id || null, fields.summary || issue.key, typeof fields.description === 'string' ? fields.description : null, fields.duedate || null, cadenceStatus, issue.key]);
        imported += 1;
      }
    }
    await query('UPDATE jira_connections SET last_synced_at=CURRENT_TIMESTAMP WHERE user_id=$1', [userId]);
    await query('INSERT INTO jira_sync_log (user_id, run_type, status, issues_imported, issues_updated, finished_at) VALUES ($1, $2, \'completed\', $3, $4, CURRENT_TIMESTAMP)', [userId, runType, imported, updated]);
    return { success: true, imported, updated };
  } catch (error) {
    await query('INSERT INTO jira_sync_log (user_id, run_type, status, error, finished_at) VALUES ($1, $2, \'failed\', $3, CURRENT_TIMESTAMP)', [userId, runType, error.message]).catch(() => {});
    throw error;
  }
}

async function pushComment(req, res) {
  try {
    const result = await query(
      `SELECT c.id, c.body, c.jira_pushed_at, t.jira_issue_key, j.site_url, j.email, j.api_token_encrypted, j.allow_comment_push
       FROM task_comments c JOIN tasks t ON t.id = c.task_id AND t.user_id = c.user_id
       JOIN jira_connections j ON j.user_id = c.user_id
       WHERE c.id = $1 AND c.user_id = $2`, [req.params.commentId, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Comment or Jira connection not found' });
    const comment = result.rows[0];
    if (!comment.allow_comment_push) return res.status(403).json({ error: 'Jira comment push is disabled' });
    if (!comment.jira_issue_key) return res.status(400).json({ error: 'Task is not linked to a Jira issue' });
    if (comment.jira_pushed_at) return res.json({ success: true, already_pushed: true });
    const response = await axios.post(`${serviceUrl()}/push-comment`, {
      site_url: comment.site_url, email: comment.email, api_token: decrypt(comment.api_token_encrypted), issue_key: comment.jira_issue_key, comment: comment.body,
    }, { headers: authHeaders(), timeout: 30000 });
    await query('UPDATE task_comments SET jira_pushed_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2', [comment.id, req.user.id]);
    res.json({ success: true, jira: response.data });
  } catch (error) { res.status(502).json({ error: error.response?.data?.error || error.message || 'Jira comment push failed' }); }
}

module.exports = { getConnection, saveConnection, testConnection, projects, sync, syncUser, pushComment };
