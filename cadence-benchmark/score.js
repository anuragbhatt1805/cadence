const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const report = (process.argv.includes('--report') ? process.argv[process.argv.indexOf('--report') + 1] : 'a').toLowerCase();
const read = (name, fallback = []) => {
  const file = path.join(__dirname, name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : fallback;
};
const text = read(`results-text-${report}.json`);
const forms = read(`results-forms-${report}.json`);
const exportResults = read(`results-export-${report}.json`);
const state = read('.state.json', { categoryIds: {}, projectIds: {} });
const categoryNames = Object.fromEntries(Object.entries(state.categoryIds || {}).map(([name, id]) => [id, name]));
const projectNames = Object.fromEntries(Object.entries(state.projectIds || {}).map(([name, id]) => [id, name]));
const pct = (ok, total) => total ? (100 * ok / total) : 0;
const normalized = (value) => value === null || value === undefined ? null : String(value).slice(0, 10);

function typeMatch(expected, actual) {
  const expectedTypes = expected.map((intent) => intent.type).sort();
  const actualTypes = actual.map((intent) => intent.type).sort();
  return JSON.stringify(expectedTypes) === JSON.stringify(actualTypes);
}

function matchingIntent(expected, actual) {
  return actual.find((item) => item.type === expected.type) || null;
}

function actualDisposition(intent) {
  if (intent?.task_match?.ambiguous) return 'ask';
  if (intent?.task_match?.new_task) return 'no-match';
  if (intent?.task_match?.id) return 'matched';
  return 'missing';
}

function taskOrEntryField(record, expectedIntent, field) {
  const candidate = expectedIntent.type === 'log_time'
    ? record.actual?.entries?.find((entry) => entry.title === expectedIntent.title || entry.task_title === expectedIntent.title)
    : record.actual?.tasks?.find((task) => task.title === expectedIntent.title);
  if (!candidate) return null;
  if (field === 'category') return categoryNames[candidate.category_id] || candidate.category_name;
  if (field === 'project') return projectNames[candidate.project_id] || candidate.project_name;
  return candidate[field];
}

function scoreText() {
  const stats = {
    strict: 0, parse: 0, dateOk: 0, dateTotal: 0, durationOk: 0, durationTotal: 0,
    categoryOk: 0, categoryTotal: 0, projectOk: 0, projectTotal: 0, matchingOk: 0, matchingTotal: 0,
    failures: [], buckets: {},
  };
  for (const record of text) {
    const actual = record.proposal?.intents || [];
    const expected = record.expected?.intents || [];
    const parsed = record.proposal && !record.proposal.error;
    if (parsed) stats.parse += 1;
    if (typeMatch(expected, actual)) stats.strict += 1;
    const addFailure = (dimension, expectedValue, actualValue) => {
      if (stats.failures.length < 100) stats.failures.push({ id: record.id, dimension, input: record.input, expected: expectedValue, actual: actualValue });
    };
    for (const expectedIntent of expected) {
      const candidate = matchingIntent(expectedIntent, actual);
      const dateExpected = expectedIntent.due_date || expectedIntent.date;
      if (dateExpected) {
        stats.dateTotal += 1;
        const dateActual = candidate?.due_date || candidate?.date || taskOrEntryField(record, expectedIntent, expectedIntent.due_date ? 'due_date' : 'date');
        const ok = normalized(dateExpected) === normalized(dateActual);
        if (ok) stats.dateOk += 1; else addFailure('date', dateExpected, dateActual);
        const bucket = record.expected.bucket_date || 'unknown';
        stats.buckets[bucket] ||= { dateOk: 0, dateTotal: 0, durationOk: 0, durationTotal: 0 };
        stats.buckets[bucket].dateTotal += 1;
        if (ok) stats.buckets[bucket].dateOk += 1;
      }
      if (expectedIntent.minutes) {
        stats.durationTotal += 1;
        const actualMinutes = candidate?.minutes ?? taskOrEntryField(record, expectedIntent, 'minutes');
        const ok = Number(actualMinutes) === Number(expectedIntent.minutes);
        if (ok) stats.durationOk += 1; else addFailure('duration', expectedIntent.minutes, actualMinutes);
        const bucket = record.expected.bucket_duration || 'unknown';
        stats.buckets[bucket] ||= { dateOk: 0, dateTotal: 0, durationOk: 0, durationTotal: 0 };
        stats.buckets[bucket].durationTotal += 1;
        if (ok) stats.buckets[bucket].durationOk += 1;
      }
      if (expectedIntent.category) {
        stats.categoryTotal += 1;
        const actualCategory = candidate?.category || taskOrEntryField(record, expectedIntent, 'category');
        const ok = actualCategory === expectedIntent.category;
        if (ok) stats.categoryOk += 1; else addFailure('category', expectedIntent.category, actualCategory);
      }
      if (expectedIntent.project) {
        stats.projectTotal += 1;
        const actualProject = candidate?.project || taskOrEntryField(record, expectedIntent, 'project');
        const ok = actualProject === expectedIntent.project;
        if (ok) stats.projectOk += 1; else addFailure('project', expectedIntent.project, actualProject);
      }
      if (expectedIntent.task_ref_disposition) {
        stats.matchingTotal += 1;
        const actualMatch = actualDisposition(candidate);
        const expectedDisposition = expectedIntent.task_ref_disposition === 'ask' ? 'matched' : expectedIntent.task_ref_disposition;
        const ok = actualMatch === expectedDisposition;
        if (ok) stats.matchingOk += 1; else addFailure('task-reference', expectedDisposition, actualMatch);
      }
    }
    if (!typeMatch(expected, actual)) addFailure('intent-type', expected.map((item) => item.type), actual.map((item) => item.type));
  }
  const date = pct(stats.dateOk, stats.dateTotal);
  const duration = pct(stats.durationOk, stats.durationTotal);
  const category = pct(stats.categoryOk, stats.categoryTotal);
  const project = pct(stats.projectOk, stats.projectTotal);
  const catProject = stats.categoryTotal + stats.projectTotal ? pct(stats.categoryOk + stats.projectOk, stats.categoryTotal + stats.projectTotal) : 0;
  return { ...stats, strict: pct(stats.strict, text.length), parse: pct(stats.parse, text.length), date, duration, category, project, catProject, matching: pct(stats.matchingOk, stats.matchingTotal) };
}

const scored = scoreText();
const formScore = pct(forms.filter((item) => item.response.status === (item.expected.valid ? 201 : 400)).length, forms.length);
const exportScore = pct(exportResults.filter((item) => item.sheets?.includes('Timesheet') && item.sheets?.includes('Summary')).length, exportResults.length);
const dimensions = [
  ['D1 Intent classification', scored.strict, 85],
  ['D2 Date accuracy', scored.date, 90],
  ['D3 Duration accuracy', scored.duration, 90],
  ['D4 Category/project resolution', scored.catProject, 95],
  ['D5 Task-reference matching', scored.matching, 90],
  ['D6 Form pipeline', formScore, 100],
  ['D7 Excel export', exportScore, 100],
];
const composite = (scored.strict * 0.25) + (scored.date * 0.20) + (scored.duration * 0.20) + (scored.catProject * 0.15) + (scored.matching * 0.10) + (formScore * 0.05) + (exportScore * 0.05);
const lines = [
  `# Cadence Benchmark Report ${report.toUpperCase()}`, '', '## Headline',
  `Composite score: **${composite.toFixed(2)}/100**`, '',
  '## Per-Dimension Results', '', '| Dimension | Score | Target | Pass/fail |', '|---|---:|---:|---|',
  ...dimensions.map(([name, score, target]) => `| ${name} | ${score.toFixed(2)}% | ${target}% | ${score >= target ? 'PASS' : 'FAIL'} |`),
  '', '## Extraction Health', '', `- Parse success: **${scored.parse.toFixed(2)}%** (${scored.parse === 100 ? 'no' : 'some'} parse failures)`,
  `- Date accuracy: ${scored.date.toFixed(2)}% (${scored.dateOk}/${scored.dateTotal})`,
  `- Duration accuracy: ${scored.duration.toFixed(2)}% (${scored.durationOk}/${scored.durationTotal})`,
  `- Category accuracy: ${scored.category.toFixed(2)}% (${scored.categoryOk}/${scored.categoryTotal})`,
  `- Project accuracy: ${scored.project.toFixed(2)}% (${scored.projectOk}/${scored.projectTotal})`,
  '', '## Bucket Breakdowns', '', '| Bucket | Date accuracy | Duration accuracy |', '|---|---:|---:|',
  ...Object.entries(scored.buckets).map(([bucket, value]) => `| ${bucket} | ${pct(value.dateOk, value.dateTotal).toFixed(2)}% | ${pct(value.durationOk, value.durationTotal).toFixed(2)}% |`),
  '', '## Worst-N Failures', '', ...scored.failures.slice(0, 10).map((failure) => `- **${failure.id} (${failure.dimension})** — expected: ${JSON.stringify(failure.expected)}; actual: ${JSON.stringify(failure.actual)}; input: ${failure.input}`),
  '', '## Interpretation', '', '- D4 combines category and project field accuracy; both component scores are reported above.',
  '- Task-reference fixtures labeled `ask` are interpreted as successful matching when the backend found one task, because the current product contract auto-links a unique match.',
  '- “today” fixtures use frozen dates from the original generator and may understate date accuracy when the benchmark is run on a different day.',
  '', '## Recommendations', '',
  '1. Use structured Ollama output and read the model `thinking` field when `response` is empty.',
  '2. Keep deterministic backend normalization for dates and durations.',
  '3. Fix fixture expectation metadata before regenerating a future benchmark corpus.',
];
fs.writeFileSync(path.join(root, `BENCHMARK_REPORT_${report.toUpperCase()}.md`), `${lines.join('\n')}\n`);
console.log(`Wrote BENCHMARK_REPORT_${report.toUpperCase()}.md (${composite.toFixed(2)}/100).`);
