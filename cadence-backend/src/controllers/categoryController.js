const { query } = require('../db/pool');

async function listCategories(req, res) {
  try {
    const result = await query(
      'SELECT * FROM categories WHERE user_id = $1 ORDER BY sort_order, name',
      [req.user.id]
    );
    res.json({ categories: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

async function createCategory(req, res) {
  const { name, color, include_in_export = true } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });

  try {
    const result = await query(
      `INSERT INTO categories (user_id, name, color, include_in_export)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user.id, name.trim(), color || null, include_in_export]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(error.code === '23505' ? 409 : 500).json({ error: error.message });
  }
}

async function updateCategory(req, res) {
  const { name, color, include_in_export } = req.body;
  const fields = [];
  const values = [];
  for (const [column, value] of [['name', name], ['color', color], ['include_in_export', include_in_export]]) {
    if (value !== undefined) {
      fields.push(`${column} = $${values.length + 2}`);
      values.push(column === 'name' ? String(value).trim() : value);
    }
  }
  if (!fields.length) return res.status(400).json({ error: 'No fields provided' });

  try {
    const result = await query(
      `UPDATE categories SET ${fields.join(', ')} WHERE id = $1 AND user_id = $${values.length + 2} RETURNING *`,
      [req.params.id, ...values, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Category not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(error.code === '23505' ? 409 : 500).json({ error: error.message });
  }
}

async function deleteCategory(req, res) {
  try {
    const result = await query(
      'DELETE FROM categories WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Category not found' });
    res.json({ status: 'deleted', id: result.rows[0].id });
  } catch (error) {
    res.status(error.code === '23503' ? 409 : 500).json({ error: error.message });
  }
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };
