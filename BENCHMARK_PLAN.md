# Cadence Accuracy Benchmark Plan

Self-contained execution contract for benchmarking Cadence's text and form
input accuracy. A fresh session with no prior conversation context can run
this end-to-end using only this document plus the repository.

## 1. Goal and Scope

Measure how accurately Cadence converts natural-language text and structured
form input into correct database state, and how correctly it exports that
state to Excel.

**In scope:**
- Text/message input via `POST /api/input/process` (full pipeline:
  extraction → pending bundle → approval → persistence)
- Form input via `POST /api/tasks` and `POST /api/timesheet/entries`
- Excel export via `POST /api/timesheet/export`
- ~1000 inputs per input type (text, form)

**Out of scope (do not attempt):**
- Voice input accuracy (no synthetic STT corpus exists)
- Jira integration (deferred behind the `jira` compose profile; no token)

## 2. Two-Report Approach (DECIDED — do not change without user approval)

Run the benchmark twice:

- **Report A — Baseline:** run against the pipeline AS-IS. Do NOT implement
  any prerequisite fixes first. Expect low date/duration scores; that is the
  point — this measures current reality.
- **Report B — Post-fix:** after implementing the Section 7 prerequisite
  fixes, re-run the identical fixture set and produce a delta comparison
  (Report B vs Report A per dimension).

Both reports use the SAME committed fixtures (Section 5), so scores are
directly comparable. Fixture files must never change between reports.

## 3. System State Snapshot (verify before starting)

Services (run from `cadence-infra/`): `docker compose up -d --build`
- All services healthy except `cadence-jira-sync` (disabled via `jira` profile
  — this is intentional; do not start it).
- Local LLM: Ollama on host, model `ornith:9b`, default provider `ollama`.

Key endpoints (backend, port 3001, JWT auth via `Authorization: Bearer`):
- `POST /api/input/process` `{ text }` → `{ pending_id, intents, questions }`
- `GET /api/pending` · `POST /api/pending/:id/approve` · `POST /api/pending/:id/discard`
- `POST /api/tasks` · `POST /api/timesheet/entries`
- `POST /api/timesheet/export` `{ month, categories }` → XLSX binary
- `GET /api/categories` · `GET /api/projects` (needed to resolve IDs)

Auth for harness: mint a JWT directly with the backend's `JWT_SECRET` (same
technique as `cadence-backend/tests/` usage); create an isolated benchmark
user directly in Postgres, delete it (cascades) when done.

Reference docs already in repo: `architecture.md`, `design.md`,
`implementation_plan.md`. Read those first if anything here is unclear.

## 4. Benchmark Dimensions and Metrics

| # | Dimension | What is measured | Primary metric | Target (Report B) |
|---|---|---|---|---|
| D1 | Intent classification | expected intent set (type+count) vs produced | strict exact-set % / per-intent F1 | 85% / 0.90 |
| D2 | Date accuracy | parsed date == expected (user timezone) | % correct, bucketed | 90% |
| D3 | Duration accuracy | minutes == expected after 15-min rounding | % correct, bucketed | 90% |
| D4 | Category/project resolution | correct ID from name | % resolved correctly | 95% |
| D5 | Task-reference matching | disposition: exact / fuzzy≥0.80 / ask / no-match | % correct disposition | 90% |
| D6 | Form pipeline | validation, rounding, assignment, due-date parse | % valid handling | ~100% |
| D7 | Excel export | rows, day subtotals, month total, summaries, rounding, category filtering | % workbooks fully correct | 100% |

Buckets for D2: absolute, relative (`tomorrow`, `next Friday`),
weekday+time (`Friday 5pm`), vague (`next week`), none.
Buckets for D3: `3h`, `2h 30m`, `90 minutes`, `half an hour`, multi-duration
in one message, none.

**Composite score** (single headline number, X/100):
D1 25 · D2 20 · D3 20 · D4 15 · D5 10 · D6 5 · D7 5.
Use the lenient (F1) D1 score in the composite. Report composite for A, B,
and delta.

## 5. Dataset Specification

- Generated programmatically, **seeded deterministically** (fixed seed, e.g.
  42), committed to repo under `cadence-benchmark/fixtures/` (~50KB JSON).
  Fixtures are the single source of truth for both reports.
- **Text corpus (1000):** ~40 templates × parameterized values (dates,
  durations, category/project names, task titles, phrasings). Distribution:
  ~45% single-intent, ~35% multi-intent, ~20% edge cases (ambiguous titles,
  no task match, missing duration, weekend mentions, multiple projects).
- **Form corpus (1000):** 500 task creates + 500 timesheet entries mixing
  valid, invalid, and boundary values (0 minutes, 26h day, bad dates,
  unknown category_id).
- **Export fixtures:** 2–3 synthetic months with precomputed totals in JSON.
- Fixture record shape (text): `{ id, input, expected: { intents: [{type,
  due_date?, minutes?, category?, project?, task_ref_disposition?}], ... } }`

## 6. Harness Specification

New directory `cadence-benchmark/` (plain Node scripts, NOT a service, no
Dockerfile):

```
cadence-benchmark/
├── fixtures/          # generated ground-truth datasets (committed)
├── generate.js        # regenerates fixtures from seed (run once; then frozen)
├── seed.js            # benchmark user, categories, projects, tasks, entries
├── run-text.js        # input/process → approve → read back persisted state
├── run-forms.js       # tasks + timesheet entries → read back
├── run-export.js      # export XLSX → parse workbook (exceljs) → diff
├── score.js           # per-dimension scoring + report writer
└── README.md          # run instructions
```

- **Read-back rule:** after approving a bundle, score what the DATABASE
  actually contains (query tasks/timesheet_entries via a benchmark-only
  internal route or direct psql through `docker compose exec`), not just the
  API response — the benchmark measures the full pipeline.
- Sequential requests, ~300ms spacing (local `ornith:9b` constraint).
  Full text run ≈ 15–25 min; forms < 2 min.
- Results stored as `results-report-a.json` / `results-report-b.json`;
  the report generator consumes both to render deltas.

## 7. Prerequisite Fixes (implement BETWEEN Report A and Report B only)

1. **Approval read-back path** — ensure approval results + persisted rows can
   be queried reliably for scoring (small API/read adjustment).
   Accept: harness can fetch exactly what each approval persisted.
2. **Relative-date and multi-duration normalization** — extend
   `normalizeDueDate` in `cadence-backend/src/mcp/tools.js` and the extraction
   prompt (`cadence-llm-client/providers/__init__.py`) for relative dates,
   weekday+time, and multiple durations per message.
   Accept: pilot cases for each D2/D3 bucket parse correctly.
3. **Form category fallback** — default task category should be "Office"
   (not alphabetically-first); TaskModal should send category/project.
   Accept: form-created tasks land in the expected category.

## 8. Execution Runbook

```bash
# 0. Stack up (from cadence-infra/)
docker compose up -d --build          # jira stays down (correct)

# 1. Harness + seed + pilot (from cadence-benchmark/)
node generate.js                      # once; fixtures then frozen
node seed.js
node run-text.js --pilot 20           # catches harness bugs cheaply

# 2. REPORT A (baseline, as-is)
node run-forms.js                     # ~2 min
node run-text.js                      # ~15-25 min
node run-export.js
node score.js --report a              # writes BENCHMARK_REPORT_A.md

# 3. Implement Section 7 fixes (normal feature work, tested normally)

# 4. REPORT B (identical fixtures)
node seed.js --reset                  # reset benchmark user's data (same fixtures)
node run-forms.js
node run-text.js
node run-export.js
node score.js --report b              # writes BENCHMARK_REPORT_B.md
                                      # (includes A-vs-B delta tables)

# 5. Cleanup
node seed.js --teardown               # deletes benchmark user (cascades)
```

Report B is only valid if the fixture files are byte-identical to Report A's
(`git diff cadence-benchmark/fixtures/` must be empty). Never regenerate
fixtures between reports.

## 9. Report Format (both reports)

`BENCHMARK_REPORT_A.md` / `BENCHMARK_REPORT_B.md` at repo root:

1. **Headline:** composite score X/100 (+ delta for B)
2. **Per-dimension table:** dimension, score, target, pass/fail
3. **Per-bucket breakdowns:** D2/D3 buckets with counts and accuracy
4. **Worst-N failures:** 10 lowest-scoring cases per dimension with raw
   input, expected, and actual (transcripts included — these drive prompt fixes)
5. **Recommendations:** ranked list of pipeline changes by expected score gain

## 10. Environment Notes

- Scores are specific to `ornith:9b` + the current extraction prompt.
  Switching models or prompts changes scores; re-run the full benchmark for
  comparisons. This is a feature — the harness is re-runnable.
- Stack must be healthy before running (`docker compose ps`); the harness
  should preflight-check `/health` on backend and llm-client and abort early.
- Benchmark user is isolated (`benchmark_user_<runid>`); teardown cascades.
- Report A's low date/duration scores are EXPECTED — do not "fix" anything
  before running it. Section 7 fixes come only between A and B.
