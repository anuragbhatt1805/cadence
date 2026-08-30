const { query } = require('../db/pool');

async function listProjects(req, res) {
  try {
    const params = [req.user.id];
    let where = 'WHERE p.user_id = $1';
    if (req.query.category_id) {
      params.push(req.query.category_id);
      where += ` AND p.category_id = $${params.length}`;
    }
    const result = await query(
      `SELECT p.*, c.name AS category_name
       FROM projects p JOIN categories c ON c.id = p.category_id
       ${where} ORDER BY p.archived, p.name`,
      params
    );
    res.json({ projects: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

async function createProject(req, res) {
  const { name, category_id, description, jira_key } = req.body;
  if (!name || !category_id) return res.status(400).json({ error: 'name and category_id are required' });
  try {
    const result = await query(
      `INSERT INTO projects (user_id, category_id, name, description, jira_key)
       SELECT $1, c.id, $2, $3, $4 FROM categories c
       WHERE c.id = $5 AND c.user_id = $1 RETURNING *`,
      [req.user.id, name.trim(), description || null, jira_key || null, category_id]
    );
    if (!result.rows.length) return res.status(400).json({ error: 'Category not found' });
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(error.code === '23505' ? 409 : 500).json({ error: error.message });
  }
}

async function updateProject(req, res) {
  const allowed = ['name', 'category_id', 'description', 'jira_key', 'archived'];
  const keys = Object.keys(req.body).filter((key) => allowed.includes(key));
  if (!keys.length) return res.status(400).json({ error: 'No valid fields provided' });

  try {
    const values = keys.map((key) => req.body[key]);
    const setClause = keys.map((key, index) => `${key} = $${index + 2}`).join(', ');
    const result = await query(
      `UPDATE projects SET ${setClause}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND user_id = $${values.length + 2} RETURNING *`,
      [req.params.id, ...values, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Project not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(error.code === '23505' ? 409 : 500).json({ error: error.message });
  }
}

async function deleteProject(req, res) {
  try {
    const result = await query('DELETE FROM projects WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.user.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Project not found' });
    res.json({ status: 'deleted', id: result.rows[0].id });
  } catch (error) {
    res.status(error.code === '23503' ? 409 : 500).json({ error: error.message });
  }
}

module.exports = { listProjects, createProject, updateProject, deleteProject };
