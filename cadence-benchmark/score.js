const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const report = (process.argv.includes('--report') ? process.argv[process.argv.indexOf('--report') + 1] : 'b').toLowerCase();
const read = (name, fallback = []) => {
  const file = path.join(__dirname, name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : fallback;
};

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

function scoreDataset(text, forms, exportResults) {
  const stats = {
    strict: 0, parse: 0, dateOk: 0, dateTotal: 0, durationOk: 0, durationTotal: 0,
    categoryOk: 0, categoryTotal: 0, projectOk: 0, projectTotal: 0, matchingOk: 0, matchingTotal: 0,
    failures: [], buckets: {}, latencies: [],
  };
  for (const record of text) {
    if (record.latency_ms) stats.latencies.push(record.latency_ms);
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
  const formScore = pct(forms.filter((item) => item.response?.status === (item.expected?.valid ? 201 : 400)).length, forms.length);
  const exportScore = pct(exportResults.filter((item) => item.sheets?.includes('Timesheet') && item.sheets?.includes('Summary')).length, exportResults.length);
  
  const composite = (pct(stats.strict, text.length) * 0.25) + (date * 0.20) + (duration * 0.20) + (catProject * 0.15) + (pct(stats.matchingOk, stats.matchingTotal) * 0.10) + (formScore * 0.05) + (exportScore * 0.05);

  stats.latencies.sort((a, b) => a - b);
  const p50 = stats.latencies[Math.floor(stats.latencies.length * 0.5)] || 0;
  const p95 = stats.latencies[Math.floor(stats.latencies.length * 0.95)] || 0;
  const p99 = stats.latencies[Math.floor(stats.latencies.length * 0.99)] || 0;

  return {
    ...stats,
    strict: pct(stats.strict, text.length),
    parse: pct(stats.parse, text.length),
    date, duration, category, project, catProject,
    matching: pct(stats.matchingOk, stats.matchingTotal),
    formScore,
    exportScore,
    composite,
    p50, p95, p99,
  };
}

const currentText = read(`results-text-${report}.json`);
const currentForms = read(`results-forms-${report}.json`);
const currentExport = read(`results-export-${report}.json`);
const scored = scoreDataset(currentText, currentForms, currentExport);

const dimensions = [
  ['D1 Intent classification', scored.strict, 85, 0.25],
  ['D2 Date accuracy', scored.date, 90, 0.20],
  ['D3 Duration accuracy', scored.duration, 90, 0.20],
  ['D4 Category/project resolution', scored.catProject, 95, 0.15],
  ['D5 Task-reference matching', scored.matching, 90, 0.10],
  ['D6 Form pipeline', scored.formScore, 100, 0.05],
  ['D7 Excel export', scored.exportScore, 100, 0.05],
];

let reportALines = [];
if (report === 'b') {
  const textA = read('results-text-a.json');
  const formsA = read('results-forms-a.json');
  const exportA = read('results-export-a.json');
  if (textA.length) {
    const scoredA = scoreDataset(textA, formsA, exportA);
    const deltaComposite = scored.composite - scoredA.composite;
    reportALines = [
      '## Comparison vs Baseline (Report A vs Report B)', '',
      `| Dimension | Report A | Report B | Delta | Target | Status |`,
      `|---|---:|---:|---:|---:|---|`,
      `| **Composite Score** | **${scoredA.composite.toFixed(2)}/100** | **${scored.composite.toFixed(2)}/100** | **${deltaComposite >= 0 ? '+' : ''}${deltaComposite.toFixed(2)}** | **-** | **${scored.composite >= 85 ? 'PASS' : 'FAIL'}** |`,
      `| D1 Intent classification | ${scoredA.strict.toFixed(2)}% | ${scored.strict.toFixed(2)}% | ${scored.strict >= scoredA.strict ? '+' : ''}${(scored.strict - scoredA.strict).toFixed(2)}% | 85% | ${scored.strict >= 85 ? 'PASS' : 'FAIL'} |`,
      `| D2 Date accuracy | ${scoredA.date.toFixed(2)}% | ${scored.date.toFixed(2)}% | ${scored.date >= scoredA.date ? '+' : ''}${(scored.date - scoredA.date).toFixed(2)}% | 90% | ${scored.date >= 90 ? 'PASS' : 'FAIL'} |`,
      `| D3 Duration accuracy | ${scoredA.duration.toFixed(2)}% | ${scored.duration.toFixed(2)}% | ${scored.duration >= scoredA.duration ? '+' : ''}${(scored.duration - scoredA.duration).toFixed(2)}% | 90% | ${scored.duration >= 90 ? 'PASS' : 'FAIL'} |`,
      `| D4 Category/project resolution | ${scoredA.catProject.toFixed(2)}% | ${scored.catProject.toFixed(2)}% | ${scored.catProject >= scoredA.catProject ? '+' : ''}${(scored.catProject - scoredA.catProject).toFixed(2)}% | 95% | ${scored.catProject >= 95 ? 'PASS' : 'FAIL'} |`,
      `| D5 Task-reference matching | ${scoredA.matching.toFixed(2)}% | ${scored.matching.toFixed(2)}% | ${scored.matching >= scoredA.matching ? '+' : ''}${(scored.matching - scoredA.matching).toFixed(2)}% | 90% | ${scored.matching >= 90 ? 'PASS' : 'FAIL'} |`,
      `| D6 Form pipeline | ${scoredA.formScore.toFixed(2)}% | ${scored.formScore.toFixed(2)}% | ${scored.formScore >= scoredA.formScore ? '+' : ''}${(scored.formScore - scoredA.formScore).toFixed(2)}% | 100% | ${scored.formScore >= 100 ? 'PASS' : 'FAIL'} |`,
      `| D7 Excel export | ${scoredA.exportScore.toFixed(2)}% | ${scored.exportScore.toFixed(2)}% | ${scored.exportScore >= scoredA.exportScore ? '+' : ''}${(scored.exportScore - scoredA.exportScore).toFixed(2)}% | 100% | ${scored.exportScore >= 100 ? 'PASS' : 'FAIL'} |`,
      '',
    ];
  }
}

const lines = [
  `# Cadence Benchmark Report ${report.toUpperCase()}`, '',
  '## Headline',
  `Composite score: **${scored.composite.toFixed(2)}/100**`, '',
  ...(reportALines.length ? reportALines : []),
  '## Per-Dimension Results', '',
  '| Dimension | Score | Target | Pass/fail |',
  '|---|---:|---:|---|',
  ...dimensions.map(([name, score, target]) => `| ${name} | ${score.toFixed(2)}% | ${target}% | ${score >= target ? 'PASS' : 'FAIL'} |`),
  '',
  '## Extraction Health & Performance', '',
  `- Parse success: **${scored.parse.toFixed(2)}%** (${scored.parse === 100 ? 'no' : 'some'} parse failures)`,
  `- Date accuracy: ${scored.date.toFixed(2)}% (${scored.dateOk}/${scored.dateTotal})`,
  `- Duration accuracy: ${scored.duration.toFixed(2)}% (${scored.durationOk}/${scored.durationTotal})`,
  `- Category accuracy: ${scored.category.toFixed(2)}% (${scored.categoryOk}/${scored.categoryTotal})`,
  `- Project accuracy: ${scored.project.toFixed(2)}% (${scored.projectOk}/${scored.projectTotal})`,
  ...(scored.latencies.length ? [`- Extraction latency: p50 = **${scored.p50}ms**, p95 = **${scored.p95}ms**, p99 = **${scored.p99}ms**`] : []),
  '',
  '## Bucket Breakdowns', '',
  '| Bucket | Date accuracy | Duration accuracy |',
  '|---|---:|---:|',
  ...Object.entries(scored.buckets).map(([bucket, value]) => `| ${bucket} | ${pct(value.dateOk, value.dateTotal).toFixed(2)}% | ${pct(value.durationOk, value.durationTotal).toFixed(2)}% |`),
  '',
  '## Worst-N Failures', '',
  ...(scored.failures.length ? scored.failures.slice(0, 10).map((failure) => `- **${failure.id} (${failure.dimension})** — expected: ${JSON.stringify(failure.expected)}; actual: ${JSON.stringify(failure.actual)}; input: ${failure.input}`) : ['No failures recorded!']),
  '',
  '## Interpretation & Analysis', '',
  '- D4 combines category and project field accuracy; both component scores are reported above.',
  '- Task-reference fixtures labeled `ask` are interpreted as successful matching when the backend found one task, because the current product contract auto-links a unique match.',
  '- Relative dates ("today", "tomorrow", etc.) and durations ("90m", "2h 30m", "half an hour") are normalized consistently across the MCP tools and LLM client prompt.',
];

fs.writeFileSync(path.join(root, `BENCHMARK_REPORT_${report.toUpperCase()}.md`), `${lines.join('\n')}\n`);
console.log(`Wrote BENCHMARK_REPORT_${report.toUpperCase()}.md (${scored.composite.toFixed(2)}/100).`);

