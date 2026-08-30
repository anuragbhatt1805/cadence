# Cadence Complete Design

## Product

Cadence combines task management and personal/work time tracking. A user can work from Telegram or the web without changing the underlying ownership, approval, or notification model.

```mermaid
flowchart LR
  INPUT[Voice, text, or form] --> INTENT[Typed intent proposal]
  INTENT --> REVIEW[Pending review]
  REVIEW -->|confirm| EXEC[Backend execution]
  REVIEW -->|edit / answer| REVIEW
  REVIEW -->|discard| END[No data mutation]
  EXEC --> TASK[Tasks, comments, timesheet]
  EXEC --> EVENTS[Redis SSE + Telegram notifications]
```

## Services and Boundaries

```mermaid
flowchart TB
  TG[Telegram] --> BOT[cadence-bot]
  BOT <--> MQ[RabbitMQ]
  MQ <--> BE[cadence-backend]
  WEB[cadence-frontend] <--> BE
  BE --> DB[(PostgreSQL only backend access)]
  BE --> REDIS[(Redis notifications/replay)]
  BE --> LLM[cadence-llm-client]
  LLM --> MODELS[Whisper + Ollama/OpenAI/Anthropic]
  BE --> JIRA[cadence-jira-sync optional]
  JIRA --> JC[Jira Cloud]
  BE --> EXPORT[cadence-export]
  EXPORT --> XLSX[XLSX bytes]
  LAND[cadence-landing] --> VIS[Public visitors]
```

- `cadence-backend` is the system of record and sole PostgreSQL client.
- `cadence-bot` talks to the backend only through RabbitMQ.
- `cadence-frontend` talks to the backend through authenticated REST and SSE.
- `cadence-llm-client` returns validated JSON proposals only; it never writes Cadence data.
- `cadence-jira-sync` and `cadence-export` are stateless bearer-protected workers with no database credentials.
- `cadence-infra` deploys all services on one internal Compose network.

## Domain Model

Users own categories, projects, tasks, comments, timesheet entries, pending bundles, settings, and integration connections. Projects belong to categories. Tasks may link to projects and timesheet entries. A comment can optionally create a linked, rounded timesheet entry.

Task statuses are `pending`, `in_progress`, `blocked`, `on_hold`, `in_review`, `done`, and `cancelled`. `started_at` and `completed_at` are activity metadata; billable/work duration comes from timesheet entries.

Timesheet entries contain date, title, description, minutes, category, optional project/task, and source. Durations round to the nearest 15 minutes at write time. User timezone, working days, and daily hours determine calendar and estimation behavior.

## Intent and Approval

The LLM extraction schema supports `create_task`, `log_time`, `create_timesheet_entry`, `complete_task`, `update_status`, and `add_comment`. One message may produce multiple intents.

The backend resolves active task references and user-owned categories/projects. Ambiguous or missing values become questions. Each bundle is independent and follows:

```text
pending -> approved
pending -> discarded
pending -> expired
```

Approval is rejected while questions remain. Edits and answers re-resolve the bundle. The state transition is atomic, so concurrent confirmation cannot execute the same bundle twice.

## Storage and Security

- PostgreSQL migrations define users, categories, projects, tasks, links, comments, events, notifications, reminders, timesheets, pending bundles, settings, and Jira logs.
- User ownership is checked on every read and mutation, including MCP and integration operations.
- Telegram `/start` registers an identity; web login uses Telegram OTP and an HTTP-only JWT cookie.
- OTP requests and failed verification attempts are throttled with Redis.
- LLM and Jira credentials are encrypted with AES-256-GCM using `ENCRYPTION_KEY`.
- Internal worker calls require `INTERNAL_API_SECRET`; production rejects development secrets.
- SSE emits event IDs and supports replay using `Last-Event-ID`.

## Integrations

### LLM

Whisper configuration is instance-wide. LLM provider, model, base URL, and cloud API key are user-scoped and sent from backend to the extraction service for each request. If extraction fails, manual task and timesheet forms remain available.

### Jira

Jira validation, project discovery, paginated incremental import, timezone-aware scheduled sync, and explicit comment push are isolated behind the optional `jira` Compose profile. Jira is under active development and may fail against live Atlassian setups; failures do not affect core task management.

### Export

The backend selects user-owned entries by month and category, then sends them to `cadence-export`. The worker generates `Timesheet` and `Summary` sheets with numeric Excel durations. Export failures affect only downloads.

## Deployment

The base Compose file keeps PostgreSQL, RabbitMQ, and Redis data ports internal. Application ports are published for the backend, frontend, and landing site. Use `docker-compose.dev-ports.yml` only for local infrastructure administration. Jira is enabled separately with the `jira` profile.

## Deferred Work

Shared task ownership, assignees, organizations, roles, mentions, and multi-user collaboration remain intentionally deferred. Jira remains optional until live Atlassian verification and operational approval are complete.
