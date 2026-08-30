# `cadence-frontend`

React/Vite web application for task management, timesheets, approvals, settings, and smart text/voice input. It has no direct access to databases, queues, Redis, LLM, Jira, or export services.

## Architecture

```mermaid
flowchart LR
  U[Browser] --> SPA[React SPA]
  SPA -->|REST| BE[cadence-backend]
  BE -->|SSE notifications| SPA
  SPA --> DASH[Dashboard]
  SPA --> TS[Timesheet]
  SPA --> AP[Approvals]
  SPA --> ADM[Admin + provider settings]
  SPA --> INPUT[Smart text/voice input]
```

## Routes and Features

- Dashboard: scoped task lists, status, priority, categories, projects, and task details.
- Timesheet: month calendar, day editor, 15-minute entry rounding, rollups, and category-filtered XLSX export.
- Approvals: review, edit, answer, confirm, or discard AI bundles shared with Telegram.
- Admin: profile, work schedule, categories, per-user LLM settings, and optional Jira settings.
- Manual forms remain available when the LLM or an integration is unavailable.

## Development

```bash
npm install
npm run dev
npm run build
```

Production serving uses Nginx and an unbuffered `/api/sse` proxy route.
