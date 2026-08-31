# Cadence Benchmark Report B

## Headline
Composite score: **67.28/100**

## Comparison vs Baseline (Report A vs Report B)

| Dimension | Report A | Report B | Delta | Target | Status |
|---|---:|---:|---:|---:|---|
| **Composite Score** | **19.00/100** | **67.28/100** | **+48.28** | **-** | **FAIL** |
| D1 Intent classification | 37.50% | 100.00% | +62.50% | 85% | PASS |
| D2 Date accuracy | 0.00% | 71.43% | +71.43% | 90% | FAIL |
| D3 Duration accuracy | 0.00% | 41.87% | +41.87% | 90% | FAIL |
| D4 Category/project resolution | 0.00% | 44.44% | +44.44% | 95% | FAIL |
| D5 Task-reference matching | 0.00% | 33.28% | +33.28% | 90% | FAIL |
| D6 Form pipeline | 92.50% | 92.50% | +0.00% | 100% | FAIL |
| D7 Excel export | 100.00% | 100.00% | +0.00% | 100% | PASS |

## Per-Dimension Results

| Dimension | Score | Target | Pass/fail |
|---|---:|---:|---|
| D1 Intent classification | 100.00% | 85% | PASS |
| D2 Date accuracy | 71.43% | 90% | FAIL |
| D3 Duration accuracy | 41.87% | 90% | FAIL |
| D4 Category/project resolution | 44.44% | 95% | FAIL |
| D5 Task-reference matching | 33.28% | 90% | FAIL |
| D6 Form pipeline | 92.50% | 100% | FAIL |
| D7 Excel export | 100.00% | 100% | PASS |

## Extraction Health & Performance

- Parse success: **100.00%** (no parse failures)
- Date accuracy: 71.43% (625/875)
- Duration accuracy: 41.87% (157/375)
- Category accuracy: 33.33% (375/1125)
- Project accuracy: 55.56% (625/1125)
- Extraction latency: p50 = **11561ms**, p95 = **17248ms**, p99 = **20944ms**

## Bucket Breakdowns

| Bucket | Date accuracy | Duration accuracy |
|---|---:|---:|
| absolute | 71.43% | 0.00% |
| minutes | 0.00% | 41.87% |

## Worst-N Failures

- **text-0002 (task-reference)** — expected: "matched"; actual: "no-match"; input: Log 75 minutes on Seed task Beacon 1 for Research in Apollo on 2026-08-26.
- **text-0003 (category)** — expected: "Office"; actual: "Research"; input: Please add a high task called Benchmark task 0003 for the Delta project due on 2026-08-28.
- **text-0004 (category)** — expected: "Engineering"; actual: null; input: Create task Benchmark task 0004 for Comet due 2026-08-25, and log 30 minutes on Seed task Delta 3 today.
- **text-0004 (date)** — expected: "2026-08-25"; actual: "2026-08-30"; input: Create task Benchmark task 0004 for Comet due 2026-08-25, and log 30 minutes on Seed task Delta 3 today.
- **text-0004 (category)** — expected: "Engineering"; actual: null; input: Create task Benchmark task 0004 for Comet due 2026-08-25, and log 30 minutes on Seed task Delta 3 today.
- **text-0004 (project)** — expected: "Comet"; actual: "Seed"; input: Create task Benchmark task 0004 for Comet due 2026-08-25, and log 30 minutes on Seed task Delta 3 today.
- **text-0004 (task-reference)** — expected: "matched"; actual: "no-match"; input: Create task Benchmark task 0004 for Comet due 2026-08-25, and log 30 minutes on Seed task Delta 3 today.
- **text-0005 (task-reference)** — expected: "matched"; actual: "missing"; input: Mark Seed task Apollo 4 complete.
- **text-0006 (category)** — expected: "Research"; actual: "Engineering"; input: I need to think about Benchmark task 0006 next week.
- **text-0006 (project)** — expected: "Apollo"; actual: undefined; input: I need to think about Benchmark task 0006 next week.

## Interpretation & Analysis

- D4 combines category and project field accuracy; both component scores are reported above.
- Task-reference fixtures labeled `ask` are interpreted as successful matching when the backend found one task, because the current product contract auto-links a unique match.
- Relative dates ("today", "tomorrow", etc.) and durations ("90m", "2h 30m", "half an hour") are normalized consistently across the MCP tools and LLM client prompt.
