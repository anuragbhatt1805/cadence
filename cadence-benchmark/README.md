# `cadence-benchmark`

Repeatable benchmark harness for Cadence text extraction, structured forms, and export flows. It is a test client, not a runtime service.

## Architecture

```mermaid
flowchart LR
  FIX[Fixtures] --> RUN[Benchmark runners]
  RUN --> API[cadence-backend / export API]
  API --> RES[JSON results]
  RES --> SCORE[Scoring and reports]
```

`.state.json` is local-only because it contains a benchmark JWT. `node_modules` is also excluded from version control.

## Development

```bash
npm install
node run-text.js
node run-forms.js
node run-export.js
node score.js
```
