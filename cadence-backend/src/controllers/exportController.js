const axios = require('axios');
const { query } = require('../db/pool');

async function exportTimesheet(req, res) {
  const { month, categories } = req.body;
  if (!/^\d{4}-\d{2}$/.test(month || '')) return res.status(400).json({ error: 'month must be YYYY-MM' });
  const categoryIds = Array.isArray(categories) ? categories : [];
  try {
    const params = [req.user.id, `${month}-01`];
    const [year, monthNumber] = month.split('-').map(Number);
    params.push(`${year + (monthNumber === 12 ? 1 : 0)}-${String(monthNumber === 12 ? 1 : monthNumber + 1).padStart(2, '0')}-01`);
    let filter = 'te.user_id = $1 AND te.entry_date >= $2 AND te.entry_date < $3';
    if (categoryIds.length) { params.push(categoryIds); filter += ` AND te.category_id = ANY($${params.length}::uuid[])`; }
    const entries = await query(
      `SELECT te.*, c.name AS category_name, p.name AS project_name, t.title AS task_title
       FROM timesheet_entries te JOIN categories c ON c.id = te.category_id
       LEFT JOIN projects p ON p.id = te.project_id LEFT JOIN tasks t ON t.id = te.task_id
       WHERE ${filter} ORDER BY te.entry_date, te.created_at`, params
    );
    const user = await query('SELECT display_name, telegram_username FROM users WHERE id = $1', [req.user.id]);
    const serviceUrl = process.env.EXPORT_SERVICE_URL || 'http://cadence-export:8002';
    const response = await axios.post(`${serviceUrl}/generate`, { month, categories: categoryIds, entries: entries.rows, user: user.rows[0] || {} }, { responseType: 'arraybuffer', headers: { Authorization: `Bearer ${process.env.INTERNAL_API_SECRET || ''}` }, timeout: 30000 });
    res.setHeader('Content-Type', response.headers['content-type']);
    res.setHeader('Content-Disposition', response.headers['content-disposition'] || `attachment; filename="cadence-timesheet-${month}.xlsx"`);
    res.send(response.data);
  } catch (error) {
    res.status(502).json({ error: error.response?.data?.error || 'Export service unavailable' });
  }
}

module.exports = { exportTimesheet };
