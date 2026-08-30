const { pool, query } = require('../db/pool');
const { notifyUser } = require('../services/notifier');

function normalizeDueDate(str) {
  if (!str) return null;
  if (typeof str !== 'string') return str;
  const clean = str.trim();
  if (clean === '' || clean.toLowerCase() === 'null' || clean.toLowerCase() === 'none' || clean === '/skip') return null;

  // 1. Try standard JS Date.parse (e.g. ISO strings like "2026-08-10T17:00:00Z" or "2026-08-10")
  const parsed = new Date(clean);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  // 2. Relative date parsing for common inputs like "Today 5am", "tomorrow 3pm", "today", "tomorrow"
  const lower = clean.toLowerCase();
  const now = new Date();
  let targetDate = new Date(now);

  if (lower.includes('tomorrow')) {
    targetDate.setDate(targetDate.getDate() + 1);
  }

  // Time extraction (e.g., "5am", "5pm", "17:00", "5:00 pm", "9am")
  const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const meridiem = timeMatch[3];

    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;

    targetDate.setHours(hours, minutes, 0, 0);
    return targetDate.toISOString();
  }

  // Default fallback if time is not parsed but "today" or "tomorrow" was matched
  if (lower.includes('today') || lower.includes('tomorrow')) {
    targetDate.setHours(17, 0, 0, 0); // Default to 5 PM
    return targetDate.toISOString();
  }

  // If unparseable, return null instead of breaking SQL insert
  console.warn(`[Tools] Unparseable due date string "${clean}", setting due_date to null`);
  return null;
}

async function createTask({ title, content, due_date, priority = 'medium', user_id, category_id = null, project_id = null, tags = [], source = 'voice', raw_transcript, skipTelegram = false }) {
  const normalizedDueDate = normalizeDueDate(due_date);
  const res = await query(
    `INSERT INTO tasks (user_id, category_id, project_id, title, content, due_date, priority, tags, source, raw_transcript)
     VALUES ($1, COALESCE($2, (SELECT id FROM categories WHERE user_id = $1 ORDER BY name LIMIT 1)), $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [user_id, category_id, project_id, title, content || null, normalizedDueDate, priority, tags, source, raw_transcript || null]
  );
  const task = res.rows[0];
  await notifyUser(user_id, 'task_created', { task }, task.id, { skipTelegram });
  return task;
}

async function updateTask({ task_id, fields, user_id, skipTelegram = false }) {
  const allowed = ['title', 'content', 'due_date', 'priority', 'status', 'category_id', 'project_id', 'tags'];
  const keys = Object.keys(fields).filter((k) => allowed.includes(k));
  if (keys.length === 0) throw new Error('No valid fields provided to update');

  if (fields.due_date !== undefined) {
    fields.due_date = normalizeDueDate(fields.due_date);
  }

  const setClause = keys.map((k, idx) => `${k} = $${idx + 2}`).join(', ');
  const values = keys.map((k) => fields[k]);

  const res = await query(
    `UPDATE tasks SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $${values.length + 2} RETURNING *`,
    [task_id, ...values, user_id]
  );
  if (res.rows.length === 0) throw new Error(`Task ${task_id} not found`);

  const task = res.rows[0];
  await notifyUser(task.user_id, 'task_updated', { task, updated_fields: keys }, task.id, { skipTelegram });
  return task;
}

async function listTasks({ user_id, status, priority, limit = 5, page = 0 }) {
  const offset = page * limit;
  let where = 'WHERE user_id = $1';
  const params = [user_id];

  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }
  if (priority) {
    params.push(priority);
    where += ` AND priority = $${params.length}`;
  }

  // Priority sorting helper
  const sortClause = `ORDER BY 
    CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END ASC,
    CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
    due_date ASC,
    created_at DESC`;

  params.push(limit, offset);
  const sql = `SELECT * FROM tasks ${where} ${sortClause} LIMIT $${params.length - 1} OFFSET $${params.length}`;
  const res = await query(sql, params);

  const countRes = await query(`SELECT COUNT(*) FROM tasks ${where}`, params.slice(0, params.length - 2));
  const total = parseInt(countRes.rows[0].count, 10);

  return {
    tasks: res.rows,
    page,
    limit,
    total,
    has_more: offset + res.rows.length < total,
  };
}

async function completeTask({ task_id, user_id, skipTelegram = false }) {
  const res = await query(
    `UPDATE tasks SET status = 'done', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING *`,
    [task_id, user_id]
  );
  if (res.rows.length === 0) throw new Error(`Task ${task_id} not found`);

  const task = res.rows[0];
  await notifyUser(task.user_id, 'task_completed', { task }, task.id, { skipTelegram });
  return task;
}

async function deleteTask({ task_id, user_id, skipTelegram = false }) {
  const res = await query('DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING *', [task_id, user_id]);
  if (res.rows.length === 0) throw new Error(`Task ${task_id} not found`);

  const task = res.rows[0];
  await notifyUser(task.user_id, 'task_deleted', { task_id }, task_id, { skipTelegram });
  return { status: 'deleted', task_id };
}

async function setStatus({ task_id, status, user_id, skipTelegram = false }) {
  const allowed = ['pending', 'in_progress', 'blocked', 'on_hold', 'in_review', 'done', 'cancelled'];
  if (!allowed.includes(status)) throw new Error(`Invalid status: ${status}`);
  const timestampClause = status === 'in_progress'
    ? 'started_at = COALESCE(started_at, CURRENT_TIMESTAMP), '
    : status === 'done'
      ? 'completed_at = COALESCE(completed_at, CURRENT_TIMESTAMP), '
      : '';
  const result = await query(
    `UPDATE tasks SET status = $1, ${timestampClause}updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND user_id = $3 RETURNING *`,
    [status, task_id, user_id]
  );
  if (!result.rows.length) throw new Error(`Task ${task_id} not found`);
  const task = result.rows[0];
  await query('INSERT INTO task_events (task_id, user_id, event_type, payload) VALUES ($1, $2, $3, $4)', [task.id, user_id, 'status_changed', JSON.stringify({ status })]);
  await notifyUser(user_id, 'status_changed', { task, status }, task.id, { skipTelegram });
  return task;
}

async function createTimesheetEntry({ user_id, task_id = null, category_id, project_id = null, title, description = null, entry_date, minutes, source = 'voice', skipTelegram = false }) {
  const numericMinutes = Number(minutes);
  if (!category_id || !title || !entry_date || !Number.isFinite(numericMinutes) || numericMinutes <= 0) {
    throw new Error('category_id, title, entry_date, and positive minutes are required');
  }
  const rounded = Math.max(15, Math.round(numericMinutes / 15) * 15);
  const result = await query(
    `INSERT INTO timesheet_entries (user_id, task_id, category_id, project_id, title, description, entry_date, minutes, source)
     SELECT $1, t.id, c.id, p.id, $5, $6, $7, $8, $9
     FROM categories c
     LEFT JOIN projects p ON p.id = $4 AND p.user_id = $1
     LEFT JOIN tasks t ON t.id = $2 AND t.user_id = $1
     WHERE c.id = $3 AND c.user_id = $1 RETURNING *`,
    [user_id, task_id, category_id, project_id, title, description, entry_date, rounded, source]
  );
  if (!result.rows.length) throw new Error('Category or related record not found');
  await notifyUser(user_id, 'timesheet_logged', { entry: result.rows[0] }, task_id, { skipTelegram });
  return result.rows[0];
}

async function addComment({ task_id, user_id, body, minutes_spent }) {
  if (!body || !String(body).trim()) throw new Error('Comment body is required');
  const taskResult = await query('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [task_id, user_id]);
  if (!taskResult.rows.length) throw new Error(`Task ${task_id} not found`);
  const task = taskResult.rows[0];
  const minutes = minutes_spent === undefined || minutes_spent === null ? null : Math.max(15, Math.round(Number(minutes_spent) / 15) * 15);
  if (minutes_spent !== undefined && (!Number.isFinite(Number(minutes_spent)) || Number(minutes_spent) <= 0)) throw new Error('minutes_spent must be positive');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let entryId = null;
    if (minutes) {
      const entry = await client.query(
        `INSERT INTO timesheet_entries (user_id, task_id, category_id, project_id, title, description, entry_date, minutes, source)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, $7, 'comment') RETURNING id`,
        [user_id, task.id, task.category_id, task.project_id, task.title, String(body).trim(), minutes]
      );
      entryId = entry.rows[0].id;
    }
    const result = await client.query(
      `INSERT INTO task_comments (task_id, user_id, body, minutes_spent, timesheet_entry_id) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [task.id, user_id, String(body).trim(), minutes, entryId]
    );
    await client.query('INSERT INTO task_events (task_id, user_id, event_type, payload) VALUES ($1, $2, $3, $4)', [task.id, user_id, 'comment_added', JSON.stringify({ comment_id: result.rows[0].id })]);
    await client.query('COMMIT');
    await notifyUser(user_id, 'comment_added', { task, comment: result.rows[0] }, task.id, { skipTelegram: true });
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

async function cascadePriority({ task_id, new_priority, user_id, reasoning }) {
  // Update target task
  const targetRes = await query('SELECT * FROM tasks WHERE id = $1', [task_id]);
  if (targetRes.rows.length === 0) throw new Error(`Task ${task_id} not found`);
  const triggerTask = targetRes.rows[0];
  if (triggerTask.user_id !== user_id) throw new Error(`Task ${task_id} does not belong to user`);
  const oldPriority = triggerTask.priority;

  await query('UPDATE tasks SET priority = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [new_priority, task_id]);

  // Adjust other pending tasks if needed based on new_priority
  let affectedTasks = [];
  if (new_priority === 'high') {
    // Demote any overflow or log cascade
    const existingHigh = await query(
      "SELECT * FROM tasks WHERE user_id = $1 AND priority = 'high' AND id != $2 AND status != 'done' ORDER BY due_date ASC",
      [user_id, task_id]
    );
    // Demote high tasks with no due date or far due date to medium if too many high tasks (>3)
    if (existingHigh.rows.length >= 3) {
      for (let i = 2; i < existingHigh.rows.length; i++) {
        const item = existingHigh.rows[i];
        await query("UPDATE tasks SET priority = 'medium', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [item.id]);
        await query(
          `INSERT INTO priority_cascade_log (trigger_task_id, affected_task_id, old_priority, new_priority, reasoning)
           VALUES ($1, $2, $3, $4, $5)`,
          [task_id, item.id, 'high', 'medium', reasoning || 'Cascaded priority rebalance']
        );
        affectedTasks.push(item.id);
        await notifyUser(user_id, 'priority_changed', { task_id: item.id, old_priority: 'high', new_priority: 'medium' }, item.id);
      }
    }
  }

  // Log trigger task priority change
  await query(
    `INSERT INTO priority_cascade_log (trigger_task_id, affected_task_id, old_priority, new_priority, reasoning)
     VALUES ($1, $2, $3, $4, $5)`,
    [task_id, task_id, oldPriority, new_priority, reasoning || 'Primary task priority update']
  );

  return {
    status: 'cascaded',
    trigger_task_id: task_id,
    affected_task_ids: affectedTasks,
  };
}

module.exports = {
  createTask,
  updateTask,
  listTasks,
  completeTask,
  deleteTask,
  setStatus,
  createTimesheetEntry,
  addComment,
  cascadePriority,
};
