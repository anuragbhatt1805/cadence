# `cadence-export`

Optional stateless XLSX worker. It receives already-authorized, backend-selected timesheet data and never accesses PostgreSQL or stores user data.

## Architecture

```mermaid
flowchart LR
  BE[cadence-backend] -->|Bearer /generate| API[Express export worker]
  API --> XLSX[ExcelJS workbook]
  XLSX --> BE
  BE --> U[Browser download]
```

`/generate` creates `Timesheet` and `Summary` sheets, applies category filtering, and writes numeric Excel durations using `[h]:mm` formatting.

## Development

```bash
npm install
node --check src/server.js
npm start
```

Set `INTERNAL_API_SECRET` to the same value used by the backend.
