# Cadence Benchmark Report A

## Headline
Composite score: **19.00/100**

## Per-Dimension Results

| Dimension | Score | Target | Pass/fail |
|---|---:|---:|---|
| D1 Intent classification | 37.50% | 85% | FAIL |
| D2 Date accuracy | 0.00% | 90% | FAIL |
| D3 Duration accuracy | 0.00% | 90% | FAIL |
| D4 Category/project resolution | 0.00% | 95% | FAIL |
| D5 Task-reference matching | 0.00% | 90% | FAIL |
| D6 Form pipeline | 92.50% | 100% | FAIL |
| D7 Excel export | 100.00% | 100% | PASS |

## Extraction Health

- Parse success: **100.00%** (no parse failures)
- Date accuracy: 0.00% (0/875)
- Duration accuracy: 0.00% (0/375)
- Category accuracy: 0.00% (0/1125)
- Project accuracy: 0.00% (0/1125)

## Bucket Breakdowns

| Bucket | Date accuracy | Duration accuracy |
|---|---:|---:|
| absolute | 0.00% | 0.00% |
| minutes | 0.00% | 0.00% |

## Worst-N Failures

- **text-0001 (date)** — expected: "2026-08-24T17:00:00.000Z"; actual: null; input: Create the Beacon Marketing task: Benchmark task 0001, due 2026-08-24, priority low.
- **text-0001 (category)** — expected: "Marketing"; actual: null; input: Create the Beacon Marketing task: Benchmark task 0001, due 2026-08-24, priority low.
- **text-0001 (project)** — expected: "Beacon"; actual: null; input: Create the Beacon Marketing task: Benchmark task 0001, due 2026-08-24, priority low.
- **text-0002 (date)** — expected: "2026-08-26"; actual: null; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0002 (duration)** — expected: 75; actual: null; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0002 (category)** — expected: "Research"; actual: null; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0002 (project)** — expected: "Apollo"; actual: null; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0002 (task-reference)** — expected: "matched"; actual: "missing"; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0002 (intent-type)** — expected: ["log_time"]; actual: ["create_task"]; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0003 (date)** — expected: "2026-08-28T17:00:00.000Z"; actual: null; input: Please add a high task called Benchmark task 0003 for the Delta project due on 2026-08-28.

## Interpretation

- D4 combines category and project field accuracy; both component scores are reported above.
- Task-reference fixtures labeled `ask` are interpreted as successful matching when the backend found one task, because the current product contract auto-links a unique match.
- “today” fixtures use frozen dates from the original generator and may understate date accuracy when the benchmark is run on a different day.

## Recommendations

1. Use structured Ollama output and read the model `thinking` field when `response` is empty.
2. Keep deterministic backend normalization for dates and durations.
3. Fix fixture expectation metadata before regenerating a future benchmark corpus.
