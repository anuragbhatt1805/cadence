# `cadence-backend`

Central Cadence orchestrator. It owns PostgreSQL, authentication, REST business rules, RabbitMQ consumption, MCP tools, pending-intent execution, Redis notifications, SSE, reminders, Jira orchestration, and export orchestration.

## Architecture

```mermaid
flowchart LR
  B[cadence-bot] --> MQ[RabbitMQ]
  F[cadence-frontend] -->|REST/SSE| API[Express API]
  MQ --> API
  API --> PG[(PostgreSQL)]
  API --> R[(Redis)]
  API -->|Bearer HTTP| L[cadence-llm-client]
  API -->|Bearer HTTP| J[cadence-jira-sync]
  API -->|Bearer HTTP| E[cadence-export]
  API --> MCP[MCP tools]
  API --> C[Reminder + Jira cron]
```

## Main Flows

- `/api/input/process` and queue `process_input` create durable pending bundles.
- `pendingIntents` resolves user-owned task/category/project references and executes approved intents.
- Explicit forms use task, timesheet, category, project, comment, and settings REST endpoints directly.
- Notifications publish to Redis/SSE and RabbitMQ bot outbound.
- Migrations run before the HTTP server accepts traffic.

## Configuration

`POSTGRES_*`, `REDIS_URL`, `RABBITMQ_URL`, `LLM_CLIENT_URL`, `INTERNAL_API_SECRET`, `MCP_BEARER_TOKEN`, `JWT_SECRET`, `ENCRYPTION_KEY`, and `FRONTEND_URL` are configured by Compose. Never use development secrets in production.

## Development

```bash
npm install
npm run dev
npm run test:live
```

`npm run test:live` expects the stack to be running. The backend is the only service permitted to access PostgreSQL.
