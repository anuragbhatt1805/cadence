const { query } = require('../db/pool');

function roundMinutes(value, increment = 15) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.max(increment, Math.round(minutes / increment) * increment);
}

function monthBounds(month) {
  if (!/^\d{4}-\d{2}$/.test(month || '')) return null;
  const [year, monthNumber] = month.split('-').map(Number);
  if (monthNumber < 1 || monthNumber > 12) return null;
  return [`${month}-01`, `${year + (monthNumber === 12 ? 1 : 0)}-${String(monthNumber === 12 ? 1 : monthNumber + 1).padStart(2, '0')}-01`];
}

async function listEntries(req, res) {
  const bounds = monthBounds(req.query.month);
  if (!bounds) return res.status(400).json({ error: 'month must be YYYY-MM' });
  try {
    const params = [req.user.id, ...bounds];
    let filters = 'te.user_id = $1 AND te.entry_date >= $2 AND te.entry_date < $3';
    if (req.query.category_id) { params.push(req.query.category_id); filters += ` AND te.category_id = $${params.length}`; }
    if (req.query.project_id) { params.push(req.query.project_id); filters += ` AND te.project_id = $${params.length}`; }
    const result = await query(
      `SELECT te.*, c.name AS category_name, p.name AS project_name, t.title AS task_title
       FROM timesheet_entries te
       JOIN categories c ON c.id = te.category_id
       LEFT JOIN projects p ON p.id = te.project_id
       LEFT JOIN tasks t ON t.id = te.task_id
       WHERE ${filters} ORDER BY te.entry_date, te.created_at`,
      params
    );
    res.json({ entries: result.rows });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function createEntry(req, res) {
  const { title, description, entry_date, category_id, project_id, task_id, minutes, source = 'manual' } = req.body;
  const rounded = roundMinutes(minutes);
  if (!title || !entry_date || !category_id || !rounded) return res.status(400).json({ error: 'title, entry_date, category_id, and positive minutes are required' });
  try {
    const result = await query(
      `INSERT INTO timesheet_entries (user_id, task_id, category_id, project_id, title, description, entry_date, minutes, source)
       SELECT $1, t.id, c.id, p.id, $2, $3, $4, $5, $6
       FROM categories c
       LEFT JOIN projects p ON p.id = $7 AND p.user_id = $1
       LEFT JOIN tasks t ON t.id = $8 AND t.user_id = $1
       WHERE c.id = $9 AND c.user_id = $1 RETURNING *`,
      [req.user.id, title.trim(), description || null, entry_date, rounded, source, project_id || null, task_id || null, category_id]
    );
    if (!result.rows.length) return res.status(400).json({ error: 'Category not found' });
    res.status(201).json(result.rows[0]);
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function updateEntry(req, res) {
  const allowed = ['title', 'description', 'entry_date', 'category_id', 'project_id', 'task_id', 'minutes'];
  const fields = Object.keys(req.body).filter((key) => allowed.includes(key));
  if (!fields.length) return res.status(400).json({ error: 'No valid fields provided' });
  const values = fields.map((key) => key === 'minutes' ? roundMinutes(req.body[key]) : req.body[key]);
  if (values.some((value) => value === null)) return res.status(400).json({ error: 'minutes must be positive' });
  try {
    if (req.body.category_id) {
      const category = await query('SELECT id FROM categories WHERE id = $1 AND user_id = $2', [req.body.category_id, req.user.id]);
      if (!category.rows.length) return res.status(400).json({ error: 'Category not found' });
    }
    if (req.body.project_id) {
      const project = await query('SELECT id FROM projects WHERE id = $1 AND user_id = $2', [req.body.project_id, req.user.id]);
      if (!project.rows.length) return res.status(400).json({ error: 'Project not found' });
    }
    if (req.body.task_id) {
      const task = await query('SELECT id FROM tasks WHERE id = $1 AND user_id = $2', [req.body.task_id, req.user.id]);
      if (!task.rows.length) return res.status(400).json({ error: 'Task not found' });
    }
    const result = await query(
      `UPDATE timesheet_entries SET ${fields.map((key, i) => `${key} = $${i + 2}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND user_id = $${values.length + 2} RETURNING *`,
      [req.params.id, ...values, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Timesheet entry not found' });
    res.json(result.rows[0]);
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function deleteEntry(req, res) {
  try {
    const result = await query('DELETE FROM timesheet_entries WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.user.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Timesheet entry not found' });
    res.json({ status: 'deleted', id: result.rows[0].id });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

async function summary(req, res) {
  const bounds = monthBounds(req.query.month);
  if (!bounds) return res.status(400).json({ error: 'month must be YYYY-MM' });
  try {
    const params = [req.user.id, ...bounds];
    let filter = 'te.user_id = $1 AND te.entry_date >= $2 AND te.entry_date < $3';
    if (req.query.category_id) { params.push(req.query.category_id); filter += ` AND te.category_id = $${params.length}`; }
    const [days, projects, categories] = await Promise.all([
      query(`SELECT entry_date, SUM(minutes)::int AS minutes FROM timesheet_entries te WHERE ${filter} GROUP BY entry_date ORDER BY entry_date`, params),
      query(`SELECT te.project_id, COALESCE(p.name, 'Unassigned') AS project_name, SUM(minutes)::int AS minutes FROM timesheet_entries te LEFT JOIN projects p ON p.id = te.project_id WHERE ${filter} GROUP BY te.project_id, p.name ORDER BY p.name`, params),
      query(`SELECT te.category_id, c.name AS category_name, SUM(minutes)::int AS minutes FROM timesheet_entries te JOIN categories c ON c.id = te.category_id WHERE ${filter} GROUP BY te.category_id, c.name ORDER BY c.name`, params),
    ]);
    res.json({ by_day: days.rows, by_project: projects.rows, by_category: categories.rows });
  } catch (error) { res.status(500).json({ error: error.message }); }
}

module.exports = { listEntries, createEntry, updateEntry, deleteEntry, summary };
