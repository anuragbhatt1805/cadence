const fs = require('node:fs');
const path = require('node:path');
const state = JSON.parse(fs.readFileSync(path.join(__dirname, '.state.json')));
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'text.json')));
const base = process.env.BENCHMARK_BASE_URL || 'http://localhost:3001';
const headers = { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function preflight() {
  const response = await fetch(`${base}/health`);
  if (!response.ok) throw new Error(`Backend health failed: ${response.status}`);
  require('node:child_process').execFileSync(
    'docker',
    ['exec', 'cadence-llm-client', 'python', '-c', "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"],
    { stdio: 'ignore' }
  );
}

async function request(url, options = {}) {
  const response = await fetch(`${base}${url}`, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.arrayBuffer();
  if (!response.ok) {
    const err = new Error(`${options.method || 'GET'} ${url}: ${response.status} ${JSON.stringify(data)}`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function main() {
  const isPilot = process.argv.includes('--pilot');
  const limit = isPilot ? (Number(process.argv[process.argv.indexOf('--pilot') + 1]) || 20) : fixtures.length;
  const reportArgIdx = process.argv.indexOf('--report');
  const report = isPilot ? 'pilot' : (reportArgIdx >= 0 ? process.argv[reportArgIdx + 1] : (process.env.BENCHMARK_REPORT || 'b'));
  
  const results = [];
  const latencies = [];

  for (const fixture of fixtures.slice(0, limit)) {
    const beforeTasks = (await request('/api/tasks?limit=1000')).tasks;
    const beforeEntries = (await request('/api/timesheet/entries?month=2026-08')).entries;
    
    const startTime = Date.now();
    let proposal = null;
    let proposalError = null;
    try {
      proposal = await request('/api/input/process', { method: 'POST', body: JSON.stringify({ text: fixture.input }) });
    } catch (e) {
      proposalError = e.message;
    }
    const extractDurationMs = Date.now() - startTime;
    latencies.push(extractDurationMs);

    let approved = null;
    let approveError = null;
    if (proposal && proposal.pending_id && (!proposal.questions || proposal.questions.length === 0)) {
      try {
        approved = await request(`/api/pending/${proposal.pending_id}/approve`, { method: 'POST' });
      } catch (e) {
        approveError = e.message;
      }
    }

    const tasks = (await request('/api/tasks?limit=1000')).tasks;
    const entries = (await request('/api/timesheet/entries?month=2026-08')).entries;

    results.push({
      id: fixture.id,
      input: fixture.input,
      expected: fixture.expected,
      proposal: proposal || { error: proposalError },
      approved,
      approveError,
      latency_ms: extractDurationMs,
      actual: {
        tasks: tasks.filter((x) => !beforeTasks.some((b) => b.id === x.id)),
        entries: entries.filter((x) => !beforeEntries.some((b) => b.id === x.id)),
      },
    });

    process.stdout.write(`\rText ${results.length}/${limit} (${extractDurationMs}ms)`);
    await wait(300);
  }
  process.stdout.write('\n');

  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;
  console.log(`Latency summary: p50=${p50}ms, p95=${p95}ms, p99=${p99}ms`);

  fs.writeFileSync(path.join(__dirname, `results-text-${report}.json`), JSON.stringify(results, null, 2) + '\n');
  console.log(`Wrote ${results.length} text results to results-text-${report}.json`);
}

preflight().then(() => main()).catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

