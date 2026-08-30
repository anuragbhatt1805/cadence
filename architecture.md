# Cadence Target Architecture

## Purpose

Cadence is a voice-first task and time-tracking system. Users can send natural language through Telegram or the web, and Cadence classifies one message into one or more actions: create a task, log time, complete a task, update status, add a comment, or create an ad-hoc timesheet entry.

Every AI-derived action is presented for confirmation before persistence. Explicit form submissions remain structured and do not require AI interpretation.

## Services

| Service | Responsibility | Database access |
| --- | --- | --- |
| `cadence-backend` | REST API, authentication, business rules, PostgreSQL owner, SSE, RabbitMQ orchestration, confirmation execution, reminders, MCP-compatible internal tools | Yes |
| `cadence-bot` | Telegram commands, voice/text/form input, confirmation and editing interactions | No |
| `cadence-llm-client` | Audio transcription and multi-intent extraction using local Ollama or a configured cloud provider | No |
| `cadence-frontend` | Task dashboard, timesheet calendar, approvals, profile/settings, voice/text/forms | No |
| `cadence-jira-sync` | Optional Jira Cloud credential validation, issue import, scheduled synchronization, explicit comment push | No |
| `cadence-export` | Monthly XLSX generation from backend-provided data | No |
| `cadence-landing` | Public marketing and documentation site | No |
| `cadence-infra` | Docker Compose deployment and shared infrastructure | N/A |

PostgreSQL, RabbitMQ, and Redis are infrastructure dependencies. Their data ports are internal by default; `docker-compose.dev-ports.yml` is an explicit local-development overlay. Ollama is hosted by the user and is not containerized by Cadence. The initial local model is `ornith:9b`. Jira runs only with the optional Compose `jira` profile and remains under active development, so it may fail against an unverified Atlassian site.

## Service Boundaries

The backend is the only service allowed to access PostgreSQL. Jira and export services are stateless workers and communicate with backend internal APIs protected by `INTERNAL_API_SECRET`. They must never receive database credentials.

The LLM client returns validated proposals and never creates, updates, or deletes records. The backend resolves references, asks for confirmation, and executes the final transaction.

The bot communicates with backend through RabbitMQ. The frontend communicates with backend through REST and SSE. No client calls the LLM, Jira, export service, Redis, RabbitMQ, or PostgreSQL directly.

## Topology

```text
Telegram ── cadence-bot ── RabbitMQ ── cadence-backend ── PostgreSQL
                                             │              Redis
                                             ├── HTTP ── cadence-llm-client ── Ollama/cloud LLM
                                             ├── HTTP ── cadence-jira-sync ── Jira Cloud
                                             └── HTTP ── cadence-export

Browser ── cadence-frontend ── REST/SSE ─────┘
Browser ── cadence-landing
```

## Core Input Flow

```text
voice/text input
  -> backend resolves user and gathers context
  -> llm-client transcribes audio when required
  -> llm-client returns a list of typed intents using the user's provider settings
  -> backend validates fields and resolves task/category/project references
  -> backend stores a pending confirmation bundle
  -> Telegram and web display the same bundle
  -> user confirms, edits, answers, or discards
  -> backend executes all approved intents transactionally
  -> notifications are sent through Telegram and SSE
```

Each bundle has its own ID and lifecycle, so multiple pending bundles can coexist safely.

## Failure Isolation

- LLM failure affects AI input only; manual task and timesheet forms remain usable.
- Jira failure affects Jira synchronization only; tasks and timesheets remain usable.
- Export failure affects downloads only; source data remains available in the web UI.
- Bot failure does not affect the web application.
- Export and Jira services use request timeouts, health endpoints, structured errors, and independent containers.
- Long-running or retryable integration work is queued or executed by the owning service rather than blocking core request processing.

## Infrastructure

Docker Compose runs PostgreSQL 16, RabbitMQ, Redis, backend, bot, LLM client, frontend, landing, Jira sync, and export services on an internal network. Only the frontend, backend, landing, and explicitly configured infrastructure management ports are externally published.

Ollama is configured with `OLLAMA_BASE_URL`, normally `http://host.docker.internal:11434`. Whisper configuration remains instance-wide through `STT_PROVIDER` and `WHISPER_MODEL`; LLM provider/model settings are user-scoped.

## Security

- Telegram `/start` remains the registration flow.
- Web login remains Telegram-delivered OTP followed by an HTTP-only JWT cookie.
- Every task, comment, category, project, timesheet, and pending bundle operation is scoped to the authenticated user.
- Cloud LLM keys and Jira tokens are encrypted at rest with an instance encryption key.
- Internal service endpoints require a bearer secret and are not published externally.
- Production deployments must not use development secrets.
