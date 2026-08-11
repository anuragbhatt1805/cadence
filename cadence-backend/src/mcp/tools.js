const { query } = require('../db/pool');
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

async function createTask({ title, content, due_date, priority = 'medium', user_id, source = 'voice', raw_transcript, skipTelegram = false }) {
  const normalizedDueDate = normalizeDueDate(due_date);
  const res = await query(
    `INSERT INTO tasks (user_id, title, content, due_date, priority, source, raw_transcript)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [user_id, title, content || null, normalizedDueDate, priority, source, raw_transcript || null]
  );
  const task = res.rows[0];
  await notifyUser(user_id, 'task_created', { task }, task.id, { skipTelegram });
  return task;
}

async function updateTask({ task_id, fields, skipTelegram = false }) {
  const allowed = ['title', 'content', 'due_date', 'priority', 'status'];
  const keys = Object.keys(fields).filter((k) => allowed.includes(k));
  if (keys.length === 0) throw new Error('No valid fields provided to update');

  if (fields.due_date !== undefined) {
    fields.due_date = normalizeDueDate(fields.due_date);
  }

  const setClause = keys.map((k, idx) => `${k} = $${idx + 2}`).join(', ');
  const values = keys.map((k) => fields[k]);

  const res = await query(
    `UPDATE tasks SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
    [task_id, ...values]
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

async function completeTask({ task_id, skipTelegram = false }) {
  const res = await query(
    `UPDATE tasks SET status = 'done', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
    [task_id]
  );
  if (res.rows.length === 0) throw new Error(`Task ${task_id} not found`);

  const task = res.rows[0];
  await notifyUser(task.user_id, 'task_completed', { task }, task.id, { skipTelegram });
  return task;
}

async function deleteTask({ task_id, skipTelegram = false }) {
  const res = await query('DELETE FROM tasks WHERE id = $1 RETURNING *', [task_id]);
  if (res.rows.length === 0) throw new Error(`Task ${task_id} not found`);

  const task = res.rows[0];
  await notifyUser(task.user_id, 'task_deleted', { task_id }, task_id, { skipTelegram });
  return { status: 'deleted', task_id };
}

async function cascadePriority({ task_id, new_priority, user_id, reasoning }) {
  // Update target task
  const targetRes = await query('SELECT * FROM tasks WHERE id = $1', [task_id]);
  if (targetRes.rows.length === 0) throw new Error(`Task ${task_id} not found`);
  const triggerTask = targetRes.rows[0];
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
  cascadePriority,
};
