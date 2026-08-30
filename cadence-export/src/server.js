const express = require('express');
const ExcelJS = require('exceljs');

const app = express();
const port = process.env.PORT || 8002;
const internalSecret = process.env.INTERNAL_API_SECRET || '';

app.use(express.json({ limit: '10mb' }));
app.use((req, res, next) => {
  if (req.path === '/health') return next();
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
  if (!internalSecret || token !== internalSecret) return res.status(401).json({ error: 'Unauthorized' });
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'cadence-export' }));
app.post('/generate', async (req, res) => {
  const { month, entries = [], user = {}, categories = [] } = req.body;
  if (!/^\d{4}-\d{2}$/.test(month || '')) return res.status(400).json({ error: 'month must be YYYY-MM' });
  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Cadence';
    workbook.created = new Date();
    const detail = workbook.addWorksheet('Timesheet');
    detail.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Day', key: 'day', width: 12 },
      { header: 'Category', key: 'category', width: 18 },
      { header: 'Project', key: 'project', width: 22 },
      { header: 'Description', key: 'description', width: 48 },
      { header: 'Hours (h:mm)', key: 'hours', width: 16 },
      { header: 'Task Ref', key: 'task', width: 30 },
    ];
    detail.insertRow(1, [`Cadence Timesheet - ${month}`]);
    detail.mergeCells('A1:G1');
    detail.getRow(1).font = { bold: true, size: 16 };
    detail.insertRow(2, [`User: ${user.display_name || user.telegram_username || ''}`]);
    detail.mergeCells('A2:G2');
    detail.insertRow(3, []);
    detail.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    detail.getRow(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF168AC2' } };

    const selectedCategories = new Set(Array.isArray(categories) ? categories : []);
    const filteredEntries = selectedCategories.size
      ? entries.filter((entry) => selectedCategories.has(entry.category_id))
      : entries;
    const sortedEntries = [...filteredEntries].sort((a, b) => String(a.entry_date).localeCompare(String(b.entry_date)));
    const byDate = new Map();
    const byProject = new Map();
    const byCategory = new Map();
    for (const entry of sortedEntries) {
      const date = String(entry.entry_date).slice(0, 10);
      const minutes = Number(entry.minutes) || 0;
      const project = entry.project_name || 'Unassigned';
      const category = entry.category_name || 'Unassigned';
      const row = detail.addRow({ date, day: new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), category, project, description: entry.description || entry.title, hours: minutes / 1440, task: entry.task_title || '' });
      row.getCell('hours').numFmt = '[h]:mm';
      byDate.set(date, (byDate.get(date) || 0) + minutes);
      byProject.set(project, (byProject.get(project) || 0) + minutes);
      byCategory.set(category, (byCategory.get(category) || 0) + minutes);
    }
    const totalMinutes = sortedEntries.reduce((sum, entry) => sum + (Number(entry.minutes) || 0), 0);
    detail.addRow({ description: 'MONTH TOTAL', hours: totalMinutes / 1440 }).font = { bold: true };
    detail.views = [{ state: 'frozen', ySplit: 4 }];
    detail.autoFilter = { from: 'A4', to: 'G4' };

    const summary = workbook.addWorksheet('Summary');
    summary.columns = [{ header: 'Group', key: 'group', width: 26 }, { header: 'Category', key: 'category', width: 20 }, { header: 'Hours (h:mm)', key: 'hours', width: 18 }, { header: 'Equivalent Days', key: 'days', width: 18 }];
    summary.addRow([`Summary - ${month}`]).font = { bold: true, size: 16 };
    summary.mergeCells('A1:D1');
    summary.addRow(['By Project']).font = { bold: true };
    for (const [project, minutes] of byProject) summary.addRow({ group: project, category: '', hours: minutes / 1440, days: minutes / 480 });
    summary.addRow([]);
    summary.addRow(['By Category']).font = { bold: true };
    for (const [category, minutes] of byCategory) summary.addRow({ group: category, category, hours: minutes / 1440, days: minutes / 480 });
    summary.addRow([]);
    summary.addRow(['Total', '', totalMinutes / 1440, totalMinutes / 480]).font = { bold: true };
    summary.getRow(3).font = { bold: true };
    summary.views = [{ state: 'frozen', ySplit: 2 }];

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="cadence-timesheet-${month}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(port, () => console.log(`[Export] cadence-export listening on ${port}`));
