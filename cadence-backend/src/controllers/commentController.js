const { pool, query } = require('../db/pool');
const { notifyUser } = require('../services/notifier');

function roundMinutes(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.max(15, Math.round(minutes / 15) * 15);
}

async function ownedTask(taskId, userId) {
  const result = await query('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [taskId, userId]);
  return result.rows[0] || null;
}

async function listComments(req, res) {
  try {
    if (!await ownedTask(req.params.taskId, req.user.id)) return res.status(404).json({ error: 'Task not found' });
    const result = await query('SELECT * FROM task_comments WHERE task_id = $1 AND user_id = $2 ORDER BY created_at', [req.params.taskId, req.user.id]);
    res.json({ comments: result.rows });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function createComment(req, res) {
  const { body, minutes_spent } = req.body;
  if (!body || !body.trim()) return res.status(400).json({ error: 'body is required' });
  const task = await ownedTask(req.params.taskId, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  const minutes = minutes_spent === undefined ? null : roundMinutes(minutes_spent);
  if (minutes_spent !== undefined && !minutes) return res.status(400).json({ error: 'minutes_spent must be positive' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let entryId = null;
    if (minutes) {
      const entry = await client.query(
        `INSERT INTO timesheet_entries (user_id, task_id, category_id, project_id, title, description, entry_date, minutes, source)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, $7, 'comment') RETURNING id`,
        [req.user.id, task.id, task.category_id, task.project_id, task.title, body.trim(), minutes]
      );
      entryId = entry.rows[0].id;
    }
    const result = await client.query(
      `INSERT INTO task_comments (task_id, user_id, body, minutes_spent, timesheet_entry_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [task.id, req.user.id, body.trim(), minutes, entryId]
    );
    await client.query(
      'INSERT INTO task_events (task_id, user_id, event_type, payload) VALUES ($1, $2, $3, $4)',
      [task.id, req.user.id, 'comment_added', JSON.stringify({ comment_id: result.rows[0].id })]
    );
    await client.query('COMMIT');
    await notifyUser(req.user.id, 'comment_added', { task, comment: result.rows[0] }, task.id);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
}

module.exports = { listComments, createComment };
