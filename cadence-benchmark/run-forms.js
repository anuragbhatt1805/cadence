const fs = require('node:fs');
const path = require('node:path');
const state = JSON.parse(fs.readFileSync(path.join(__dirname, '.state.json')));
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'forms.json')));
const base = process.env.BENCHMARK_BASE_URL || 'http://localhost:3001';
const headers = { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' };

async function request(url, options = {}) {
  const response = await fetch(`${base}${url}`, { ...options, headers });
  const data = await response.json();
  return { status: response.status, data };
}

async function main() {
  const reportArgIdx = process.argv.indexOf('--report');
  const report = reportArgIdx >= 0 ? process.argv[reportArgIdx + 1] : (process.env.BENCHMARK_REPORT || 'b');
  const results = [];

  for (const fixture of fixtures) {
    const input = {
      ...fixture.input,
      category_id: state.categoryIds[fixture.input.category],
      project_id: state.projectIds[fixture.input.project],
    };
    const endpoint = fixture.kind === 'task' ? '/api/tasks' : '/api/timesheet/entries';
    const response = await request(endpoint, { method: 'POST', body: JSON.stringify(input) });
    results.push({ ...fixture, response });
  }

  fs.writeFileSync(path.join(__dirname, `results-forms-${report}.json`), JSON.stringify(results, null, 2) + '\n');
  console.log(`Processed ${results.length} form fixtures and wrote results-forms-${report}.json.`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

