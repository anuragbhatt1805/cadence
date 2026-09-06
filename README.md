# Cadence

Cadence is a voice-first task and time-tracking platform. Users send natural language through Telegram or the web; Cadence extracts one or more proposed actions, resolves them against the user's data, asks for confirmation, and only then persists the approved changes.

Jira is optional and under active development. It may fail against live Atlassian setups and is isolated from core task management.


## Complete Architecture

```mermaid
flowchart LR
  T[Telegram] --> B[cadence-bot]
  B -->|bot-inbound/outbound| MQ[RabbitMQ]
  W[Browser] --> F[cadence-frontend]
  F -->|REST + SSE| BE[cadence-backend]
  MQ --> BE
  BE --> DB[(PostgreSQL)]
  BE --> R[(Redis)]
  BE -->|extract + user settings| L[cadence-llm-client]
  L --> STT[Whisper]
  L --> AI[Ollama / OpenAI / Anthropic]
  BE -->|optional bearer HTTP| J[cadence-jira-sync]
  J --> JC[Jira Cloud]
  BE -->|bearer HTTP| E[cadence-export]
  E --> XLSX[XLSX download]
  P[cadence-landing] --> W
  I[cadence-infra] -. deploys .-> BE
  I -. deploys .-> B
  I -. deploys .-> F
  I -. deploys .-> L
  I -. deploys .-> J
  I -. deploys .-> E
```

### AWS Cloud Architecture Design

<video src="aws-elk-1788688645422.webm" controls="controls" width="100%" title="AWS Cloud Architecture Design">
  Your browser does not support the video tag.
</video>

*(Video walkthrough: Multi-tier AWS VPC, Route 53, CloudFront + S3 frontend hosting, EKS backend microservices with in-cluster RabbitMQ, Amazon Bedrock AI extraction, Amazon ElastiCache Valkey, and RDS PostgreSQL Multi-AZ.)*

### Request Flow

```text
Telegram/web voice or text
  -> backend authenticates the user
  -> LLM client transcribes audio and returns validated intents
  -> backend resolves tasks, categories, projects, dates, and durations
  -> pending_intents bundle is stored
  -> Telegram and web show the same bundle
  -> user edits, answers, confirms, or discards
  -> backend executes approved operations and emits notifications
```

Explicit forms bypass the LLM and write through the same backend business rules.

## Services

| Directory | Responsibility | Data boundary |
|---|---|---|
| `cadence-backend` | REST API, auth, PostgreSQL, queue orchestration, pending execution, MCP tools, SSE, reminders | Only service with database access |
| `cadence-bot` | Telegram polling, commands, voice/text/forms, confirmation and editing UI | RabbitMQ only |
| `cadence-llm-client` | Whisper transcription and extraction-only multi-intent proposals | No Cadence writes or database |
| `cadence-frontend` | Dashboard, timesheet calendar, approvals, settings, smart input | REST/SSE only |
| `cadence-jira-sync` | Optional Jira validation, project discovery, incremental import, comment push | Stateless; bearer-protected |
| `cadence-export` | Stateless category-filtered monthly XLSX generation | Backend-provided data only |
| `cadence-landing` | Public product and documentation site | Static web content |
| `cadence-infra` | Compose topology, migrations startup, health checks, network, volumes | Deployment configuration |
| `cadence-benchmark` | Repeatable text, form, and export benchmark harness | Test data only |

## Data and Security

- PostgreSQL stores users, tasks, categories, projects, comments, timesheet entries, pending bundles, notifications, and integration audit logs.
- RabbitMQ carries bot inbound/outbound messages; Redis carries notification pub/sub and SSE replay buffers.
- LLM provider/model settings are user-scoped; cloud keys and Jira tokens are encrypted with AES-256-GCM.
- Telegram `/start` registers users. Web login uses Telegram-delivered OTP and an HTTP-only JWT cookie.
- Internal Jira/export/LLM requests use `INTERNAL_API_SECRET`; development secrets are rejected in production.
- PostgreSQL, RabbitMQ, and Redis data ports are internal by default. Use `cadence-infra/docker-compose.dev-ports.yml` only for local administration.

## Quick Start

```bash
cd cadence-infra
cp .env.example .env
# Set TELEGRAM_BOT_TOKEN, JWT_SECRET, INTERNAL_API_SECRET, ENCRYPTION_KEY.
docker compose up --build
```

Optional local infrastructure ports:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev-ports.yml up --build
```

Optional Jira service:

```bash
docker compose --profile jira up --build cadence-jira-sync
```

See [STEPS.md](STEPS.md), [architecture.md](architecture.md), [design.md](design.md), and [BENCHMARK.md](BENCHMARK.md) for setup, boundaries, product behavior, and accuracy evaluations.

## Accuracy & Benchmarks

Cadence includes an end-to-end automated benchmark suite evaluating text extraction, form processing, and Excel export across 2,000+ fixtures:

- **Benchmark Composite Score**: **`67.28 / 100`**
- **Intent Classification Precision**: **`100.00%`** (0 format or grammar failures)
- **Structured Form Pipeline**: **`92.50%`**
- **Excel Export Correctness**: **`100.00%`** PASS

See the full evaluation, parameter details, latency profiles, and failure root-cause analysis in [BENCHMARK.md](BENCHMARK.md).


## Development Checks

```bash
cd cadence-backend && npm run test:live
cd cadence-frontend && npm run build
cd cadence-jira-sync && npm test
```

## License

MIT. See the individual service directories for service-specific details.

