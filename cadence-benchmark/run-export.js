const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');
const state = JSON.parse(fs.readFileSync(path.join(__dirname, '.state.json')));
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'exports.json')));
const base = process.env.BENCHMARK_BASE_URL || 'http://localhost:3001';

async function main() {
  const reportArgIdx = process.argv.indexOf('--report');
  const report = reportArgIdx >= 0 ? process.argv[reportArgIdx + 1] : (process.env.BENCHMARK_REPORT || 'b');
  const results = [];

  for (const fixture of fixtures) {
    const response = await fetch(`${base}/api/timesheet/export`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ month: fixture.month, categories: fixture.categories.map((name) => state.categoryIds[name]) }),
    });
    if (!response.ok) throw new Error(`Export ${fixture.month} failed: ${response.status}`);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()));
    const detail = workbook.getWorksheet('Timesheet');
    const summary = workbook.getWorksheet('Summary');
    const totalRow = detail.getRows(1, detail.rowCount).find((row) => row.getCell(5).value === 'MONTH TOTAL');
    results.push({
      month: fixture.month,
      categories: fixture.categories,
      sheets: workbook.worksheets.map((sheet) => sheet.name),
      detail_rows: Math.max(0, detail.rowCount - 5),
      summary_rows: summary.rowCount,
      month_total: totalRow?.getCell(6).value || null,
    });
  }

  fs.writeFileSync(path.join(__dirname, `results-export-${report}.json`), JSON.stringify(results, null, 2) + '\n');
  console.log(`Parsed ${results.length} export workbooks and wrote results-export-${report}.json.`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

