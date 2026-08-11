# Cadence — System Architecture

**App name: Cadence** · **Telegram bot: Echo**

Voice/text memo → Echo (Telegram bot) → queue → backend → llm-client (STT + extraction) → backend (MCP tools, business logic) → Postgres → result flows back to Echo via queue, edited into the original message → mirrored to web via SSE.

---

## 0. Repository Layout

Five independent repositories, each with its own `Dockerfile`, composed together by a root `docker-compose.yml` (in a `cadence-infra` repo, or whichever repo you designate as the compose root):

```
cadence-bot/          (Python)   — Echo, the Telegram client
cadence-llm-client/   (Python)   — internal-only LLM gateway + MCP client
cadence-backend/      (Node.js)  — REST API + MCP server + business logic + orchestration
cadence-frontend/     (React)    — web UI
cadence-infra/        (—)        — docker-compose.yml, shared network/env config, docs
```

**Access rules (important, corrected from earlier draft):**

- `cadence-bot` **never** calls `cadence-llm-client` directly. It only publishes to a queue and consumes from a queue — `backend` is the sole orchestrator.
- `cadence-llm-client` **only** talks to `cadence-backend` (internal API in, MCP call out). No other service — not the bot, not the frontend — is allowed to reach it directly, even on the internal network.
- `cadence-frontend` talks only to `cadence-backend` (REST + SSE), never to `llm-client` or the queue directly.

This keeps `backend` as the single orchestration point: every AI-touching operation, from any surface, flows through it.

---

## 1. High-Level Diagram

```
┌──────────────────────────────────── DOCKER COMPOSE NETWORK ─────────────────────────────────────┐
│                                                                                                     │
│   ┌───────────────┐                                          ┌────────────────────────────────┐  │
│   │  cadence-bot   │                                          │        cadence-backend          │  │
│   │  (Echo)        │                                          │        Node.js                   │  │
│   │  Python        │                                          │                                   │  │
│   │                │──(1) publish──▶  ┌──────────────┐        │  - REST API (frontend)            │  │
│   │  Commands:     │   bot-inbound     │              │        │  - MCP Server (tools)              │  │
│   │  /start /new   │                   │  RabbitMQ    │◀──(2)──│    consumes bot-inbound            │  │
│   │  /list         │                   │              │  poll  │  - business logic                   │  │
│   │  /complete     │◀──(6) consume────│  - bot-inbound │        │  - orchestrates llm-client calls    │  │
│   │                │   bot-outbound    │  - bot-outbound│──(5)──▶│  - SSE notification queue            │  │
│   │  Edits/sends   │                   │                │ publish│                                       │  │
│   │  message with  │                   └──────────────┘        └───────┬──────────┬───────────┬───────┘  │
│   │  result        │                                                    │          │           │          │
│   └────────────────┘                                             (3) internal  (7) reads/  (4) MCP result  │
│                                                                     HTTP API    writes      (llm-client     │
│                                                                        │          │          calls MCP tool  │
│                                                                        ▼          ▼          on backend)     │
│                                                            ┌──────────────────┐ ┌──────────┐ ┌───────────┐  │
│                                                            │ cadence-llm-client│ │PostgreSQL│ │   Redis    │  │
│                                                            │  Python           │ │  users   │ │ - OTP      │  │
│                                                            │  - Whisper STT    │ │  tasks   │ │ - SSE state│  │
│                                                            │  - LLM extraction │ │  notif.  │ │ - cache    │  │
│                                                            │  - MCP client     │ └──────────┘ └───────────┘  │
│                                                            │  - LLM_PROVIDER=  │                              │
│                                                            │    env (cloud/    │                              │
│                                                            │    local)         │                              │
│                                                            └──────────────────┘                              │
└───────────────────────────────────────────────────────────────────────────────────────────────────────────┘
                                                                     │
                                                          SSE stream │ (8)
                                                                     ▼
                                                        ┌────────────────────┐
                                                        │  cadence-frontend   │
                                                        │  React              │
                                                        │  - task list/edit   │
                                                        │  - OTP login        │
                                                        │  - manual + AI add  │
                                                        │  - live notif feed  │
                                                        └────────────────────┘
```

**Flow steps (voice/text task creation via Telegram):**

1. User sends voice or text to Echo → `cadence-bot` publishes a message to RabbitMQ's `bot-inbound` queue (payload: `chat_id`, `user_id`, audio bytes or text, message id for later editing)
2. `cadence-bot` immediately replies with a lightweight "Processing your task..." message (keeps the UX responsive) and records the message id so it can edit it later
3. `cadence-backend` consumes `bot-inbound`, calls `cadence-llm-client`'s internal HTTP API (`POST /process`) with the audio/text payload
4. `llm-client` runs Whisper STT (if audio) → runs the extraction LLM → returns structured task fields (`title`, `content`, `due_date`, `priority`) to `backend` as the HTTP response — **or**, if the extraction itself implies a task/priority action, `llm-client` calls back into `backend`'s MCP tools (`create_task`, `cascade_priority`, etc.) as part of the same request lifecycle
5. `backend` (having received either the structured result or the MCP tool's outcome) finalizes the task write to Postgres if not already done by the MCP call, then publishes the final result to RabbitMQ's `bot-outbound` queue, keyed by the original message id
6. `cadence-bot` consumes `bot-outbound`, **edits** the original "Processing..." message in place with the final confirmation (e.g. "✅ Task added: _Buy groceries_, due tomorrow 6pm, priority: medium")
7. In parallel, `backend` reads/writes Redis for OTP + SSE delivery state as needed
8. `backend` also emits an SSE event for the same change; if the frontend is connected it streams live, if not, the event is buffered (Redis) and flushed on next reconnect

**Why route the STT/extraction result through backend rather than have `llm-client` write directly to Postgres:** `backend` remains the only service with direct DB access and the only service that decides final business rules (e.g. whether a cascade applies, how the write is validated) — `llm-client` proposes structured data, `backend` disposes.

---

## 2. Components

### 2.1 `cadence-bot` — Echo (Python)

| Responsibility               | Detail                                                                                                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Command handling             | `/start` (registration), `/new` (start task creation — voice or guided text), `/list`, `/complete`                                                                                                  |
| Voice/text ingestion         | Downloads voice file (if audio) or captures text, publishes to RabbitMQ `bot-inbound` — **does not call any other service directly**                                                                |
| Processing UX                | Sends an immediate "Processing..." placeholder reply, tracks `(chat_id, message_id)` so the eventual result can edit that same message rather than sending a new one                                |
| Result/notification delivery | Consumes RabbitMQ `bot-outbound` — this single queue carries _everything_ Echo needs to say to a user: task-creation results, cascade side-effects, due-date reminders, and OTP codes for web login |
| Config                       | `TELEGRAM_BOT_TOKEN` via env, RabbitMQ connection string — no knowledge of `llm-client` or Postgres at all                                                                                          |

Echo is intentionally "dumb": publish input, consume output, never orchestrate.

### 2.2 `cadence-llm-client` (Python) — internal only, backend-only access

| Responsibility  | Detail                                                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LLM abstraction | `LLM_PROVIDER` env var (`openai`, `anthropic`, `ollama`, etc.) plus provider-specific keys/endpoints — swappable at deploy time without code changes                                                                                                                                                       |
| STT             | Whisper (local model or cloud STT API, same env-driven pattern)                                                                                                                                                                                                                                            |
| Extraction      | Structured-output prompt turning transcript → task fields (`title`, `content`, `due_date`, `priority`)                                                                                                                                                                                                     |
| API surface     | One HTTP API, reachable **only from `cadence-backend`** on the internal Compose network (no published port, and ideally network-policy-restricted to backend's container if the Compose setup supports it) — e.g. `POST /process` accepting audio or text, optional `text/event-stream` streaming response |
| MCP client      | Holds the MCP client connection to `cadence-backend`'s MCP server; when extraction implies a task action, calls the relevant tool (`create_task`, `cascade_priority`, etc.) as part of handling the same request from backend                                                                              |
| Access boundary | Never called by `cadence-bot` or `cadence-frontend` directly — `cadence-backend` is the only caller, full stop                                                                                                                                                                                             |

Streaming is optional per the brief — if backend doesn't request `stream=true`, `llm-client` just returns the final structured result in one response.

### 2.3 `cadence-backend` (Node.js) — the orchestrator

| Responsibility       | Detail                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REST API             | Serves `cadence-frontend` — task CRUD, auth/OTP endpoints, SSE endpoint                                                                                                                            |
| MCP Server           | Exposes tools for `llm-client` to call (see §4)                                                                                                                                                    |
| Queue consumer       | Consumes RabbitMQ `bot-inbound`, calls `llm-client`, publishes results to `bot-outbound` — this is the orchestration hub connecting Echo's input to the AI pipeline and back                       |
| Business logic       | Task creation, listing, completion, **priority cascade** (via a dedicated MCP tool the LLM invokes — see §4.1), due-date reminder scheduling                                                       |
| Notification fan-out | On any user-facing event, backend does two things: (a) publishes to `bot-outbound` for Telegram delivery, (b) writes an SSE event + stores in Redis for the frontend, flushed on connect/reconnect |
| Cron                 | Periodic due-date check → triggers the same notification fan-out                                                                                                                                   |

### 2.4 `cadence-frontend` (React)

| Responsibility | Detail                                                                                                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth           | Username (linked to `telegram_chat_id`) → request OTP → backend generates OTP, stores in Redis (5 min TTL), publishes to `bot-outbound` → Echo sends it → user enters OTP on web → session issued                                                             |
| Task view      | List, edit, complete — mirrors Telegram capabilities                                                                                                                                                                                                          |
| Task creation  | **Method 1**: manual form (title, content, due date, priority) → straight to backend REST. **Method 2**: free-text/AI box → backend REST endpoint that internally calls `llm-client` (same as the bot's path) — frontend never talks to `llm-client` directly |
| Notifications  | SSE client — live feed while connected; on reconnect, backend flushes anything queued while offline                                                                                                                                                           |

### 2.5 Data layer

| Service        | Use                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **PostgreSQL** | Source of truth: `users`, `tasks`, `notifications` (audit/history) — only `cadence-backend` has credentials                                |
| **RabbitMQ**   | Durable cross-service messaging: `bot-inbound` (Echo → backend, raw input), `bot-outbound` (backend → Echo, all results/notifications/OTP) |
| **Redis**      | Ephemeral/stateless-scaling concerns: OTP storage (5 min TTL), SSE connection/delivery state, general caching                              |

---

## 3. Multi-User Onboarding (auto-registration)

First contact with Echo _is_ registration — no separate signup step for the bot:

```
User sends /start to Echo
        │
        ▼
cadence-bot publishes to bot-inbound: { type: "register", telegram_chat_id, username, first_name }
        │
        ▼
backend consumes → checks users table by telegram_chat_id
        │
   ┌────┴────┐
   │ exists? │
   └────┬────┘
     no │ yes
        │  └──────────────▶ backend publishes welcome-back message to bot-outbound
        ▼
backend creates row in `users` (telegram_chat_id UNIQUE constraint enforces idempotency —
use INSERT ... ON CONFLICT (telegram_chat_id) DO NOTHING RETURNING *, re-fetch if no row returned)
        │
        ▼
backend publishes to bot-outbound: "Welcome! Send a voice note or type /new to add your first task."
        │
        ▼
cadence-bot consumes bot-outbound, sends the welcome message
```

Every downstream job (MCP calls, task rows) carries `user_id` (not `chat_id`) once resolved by `backend` — the DB layer never needs to know about Telegram specifics, and this keeps the model clean if a non-Telegram signup path is ever added.

### Web app login — OTP delivered via Echo

No separate password. Flow:

```
User enters Telegram username on cadence-frontend login screen
        │
        ▼
frontend → backend: POST /auth/request-otp { telegram_username }
        │
        ▼
backend looks up users row by telegram_username → gets telegram_chat_id
        │
        ▼
backend generates 6-digit OTP → stores in Redis: key=otp:{user_id}, value=OTP, TTL=300s
        │
        ▼
backend publishes to RabbitMQ bot-outbound: { type: "otp", chat_id, code: OTP }
        │
        ▼
cadence-bot (Echo) consumes bot-outbound → sends Telegram message: "Your Cadence login code: XXXXXX"
        │
        ▼
User enters code on frontend → POST /auth/verify-otp { telegram_username, code }
        │
        ▼
backend checks Redis key matches + not expired → issues session (JWT, httpOnly cookie) → deletes Redis key
```

If the user isn't yet registered (no `users` row / no linked `telegram_chat_id`), `request-otp` fails with a clear "start a chat with Echo first" error — registration always originates from Telegram, which naturally guarantees every web user has a valid delivery channel for OTPs.

---

## 4. MCP Tool Contract (backend exposes, llm-client calls)

```
create_task(title, content?, due_at?, priority?, user_id) → {task_id, status}
update_task(task_id, fields) → {task_id, status}
list_tasks(user_id, filter?) → Task[]
complete_task(task_id) → {status}
delete_task(task_id) → {status}
cascade_priority(task_id, new_priority, user_id) → {affected_task_ids: [...], status}
```

The LLM's job is narrow: turn a transcript into one of these tool calls with correctly-typed arguments. Keep the system prompt tight and give it few-shot examples — small/local models drift on schema adherence without them; larger cloud models are more forgiving but should still get the same structured schema for consistency across providers.

### 4.1 `cascade_priority` — priority cascade tool

The **LLM itself decides** when a new/updated task should affect the priority of others (e.g. "this is urgent, bump it above everything else"), and expresses that decision as an explicit call to this dedicated tool — rather than backend applying a fixed deterministic rule.

- `llm-client` does the reasoning (it sees the full context: existing task list + the new task's stated urgency) and decides whether cascading is warranted.
- `backend`'s implementation of `cascade_priority` is intentionally "dumb" — it just applies whatever reordering the LLM decided (validates bounds, persists, returns which tasks changed) and fires the standard notification fan-out (§2.3) for every affected task so both Telegram and web reflect the change.
- To let the LLM "see" existing tasks before deciding, `llm-client` should call `list_tasks` first as part of its reasoning turn, then decide whether to also call `cascade_priority` — a two-tool-call pattern, not a single blind call.
- Worth logging every cascade decision (which task triggered it, which tasks were affected, old→new priority) for later review of whether the LLM's judgment is behaving sensibly — a `priority_cascade_log` table is cheap insurance (see §5).

---

## 5. Data Model (Postgres, first pass)

```sql
users (
  id UUID PK,
  telegram_chat_id BIGINT UNIQUE NOT NULL,   -- registration always originates from Telegram
  telegram_username TEXT UNIQUE NOT NULL,    -- what the user types into the web login screen
  display_name TEXT,
  timezone TEXT DEFAULT 'UTC',
  created_at TIMESTAMPTZ
)

tasks (
  id UUID PK,
  user_id UUID FK -> users,
  title TEXT NOT NULL,
  content TEXT,
  due_date TIMESTAMPTZ,
  priority TEXT CHECK (priority IN ('low','medium','high')),
  status TEXT CHECK (status IN ('pending','in_progress','done')) DEFAULT 'pending',
  source TEXT CHECK (source IN ('voice','text','manual')) DEFAULT 'voice',
  raw_transcript TEXT,          -- audit trail: what the user actually said (voice/text sources only)
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)

notifications (
  id UUID PK,
  user_id UUID FK -> users,
  task_id UUID FK -> tasks NULL,      -- null for non-task notifications (e.g. system messages, OTP)
  type TEXT,                          -- 'task_created', 'task_completed', 'due_reminder', 'priority_changed', 'otp'
  payload JSONB,                      -- message content, structured
  delivered_telegram_at TIMESTAMPTZ,  -- set once bot-outbound consumption is confirmed
  delivered_web_at TIMESTAMPTZ,       -- set when SSE flush actually reaches the frontend
  created_at TIMESTAMPTZ
)

priority_cascade_log (
  id UUID PK,
  trigger_task_id UUID FK -> tasks,
  affected_task_id UUID FK -> tasks,
  old_priority TEXT,
  new_priority TEXT,
  reasoning TEXT,           -- optional: LLM's stated reasoning, useful for debugging/audit
  created_at TIMESTAMPTZ
)
```

**Notes:**

- `users` has no email/password fields — auth is 100% OTP-via-Telegram.
- `notifications` doubles as the audit log for **all** notification types and tracks delivery to each channel independently — useful for debugging "why didn't I get pinged" issues.
- `priority_cascade_log` is optional but cheap, and valuable for evaluating whether the LLM's cascade decisions are sound over time.

---

## 6. Network / Deployment Notes

All five services run in **one Docker Compose deployment** (single host, or later a docker-swarm/k8s migration of the same topology):

- **Internal network**: `llm-client`, RabbitMQ, Redis, and Postgres are only reachable inside the Compose network — no published ports. `llm-client` should be restricted (via Compose network segmentation, or at minimum an internal-only bearer token) so that only `backend` can reach it — bot and frontend must never have a route to it. Only `cadence-bot` (outbound to Telegram's API) and `cadence-frontend` + `cadence-backend` (inbound from browsers, behind a reverse proxy/TLS terminator like Caddy or nginx) need external exposure.
- **LLM provider egress**: if `LLM_PROVIDER` is set to a cloud provider, `llm-client` needs outbound HTTPS to that provider's API. If set to local (e.g. Ollama as a sixth container), no external egress needed for inference — worth adding an `ollama` service to Compose as an optional profile so both modes are supported by the same compose file.
- **Secrets**: `TELEGRAM_BOT_TOKEN`, `LLM_PROVIDER` + provider API key(s), Postgres/RabbitMQ/Redis credentials — all via `.env` file(s) per service, never baked into images.
- **MCP endpoint auth**: even on an internal-only network, worth putting a shared-secret bearer token on `backend`'s MCP server so a compromised or misconfigured container can't silently start writing tasks for arbitrary users.
- **Message correlation**: `bot-inbound`/`bot-outbound` messages should carry a correlation id (e.g. the original Telegram `message_id` or a generated request id) so backend can match a `bot-outbound` result back to the right chat and, for the "edit in place" UX, the right message to edit.

---

## 7. Suggested Build Order

1. `cadence-infra`: Docker Compose skeleton with just Postgres + RabbitMQ + Redis — get the data layer running before any app code
2. `cadence-backend`: schema + REST CRUD for `users`/`tasks` (no MCP yet), registration logic — every other service depends on `user_id` resolution being correct early
3. `cadence-backend`: wrap CRUD as MCP tools (§4), test with an MCP inspector/CLI directly — don't wait for `llm-client` to exist to validate the tool contract
4. `cadence-backend`: RabbitMQ consumer skeleton for `bot-inbound` + publisher for `bot-outbound`, using a trivial echo-back message — proves the queue orchestration pattern before AI is involved
5. `cadence-bot`: `/start` (registration) and `/list`/`/complete` — publishes to `bot-inbound`, consumes `bot-outbound`, no voice yet — validates bot ↔ queue ↔ backend round-trip
6. `cadence-llm-client`: stand up the internal API with `LLM_PROVIDER=cloud` first (fastest to validate extraction quality without local model setup) — STT + extraction only, log the structured output, no MCP call yet
7. `cadence-backend`: wire `bot-inbound` consumer to call `llm-client`, then call its own MCP tools with the result, then publish to `bot-outbound` — full voice-to-task pipeline live end-to-end
8. `cadence-bot`: implement the "Processing..." placeholder + message-edit-on-result UX
9. `cadence-llm-client`: add local provider support (Ollama, etc.) behind the same `LLM_PROVIDER` switch — validate parity with cloud output
10. `cadence-backend`: implement `cascade_priority` tool + cron due-date reminder job
11. `cadence-frontend`: OTP login flow (depends on the queue path from step 4/7 already working), then task list/edit/manual-add, then AI-add (reuses the same backend endpoint that calls `llm-client`), then SSE notification feed last

This order front-loads the riskiest unknowns (queue orchestration correctness, extraction reliability across providers) before investing in UI polish, and validates the bot↔queue↔backend round-trip before AI is even in the picture.

---

## 8. Open Questions to Resolve Before Coding

- **`/new` command UX**: should `/new` prompt a structured multi-step form (title → due date → priority, via Telegram's reply keyboard) as a manual-entry alternative to voice, or is `/new` purely "send your voice/text now, no guided steps"?
- **What counts as "due soon"** for the cron reminder — fixed offset (e.g. 1 hour before `due_date`) or user-configurable per task/globally?
- **JWT/session mechanism** for the frontend once OTP verifies — short-lived JWT in an httpOnly cookie is the common default; confirm that's acceptable or if you want refresh-token rotation from day one.
- **Queue delivery guarantees**: should `bot-inbound`/`bot-outbound` use manual ack (safer, reprocesses on crash) or auto-ack (simpler, risk of dropped messages on backend crash mid-processing)? Manual ack is recommended given the multi-step orchestration involved.
- **Timeout handling**: if `llm-client` (or its upstream cloud LLM) is slow/down, how long does backend wait before publishing a failure message to `bot-outbound` so Echo can edit the placeholder to "Sorry, something went wrong — try again"? Worth a hard timeout (e.g. 30–60s) rather than leaving the user's message stuck on "Processing..." indefinitely.
- Audio format from Telegram is `.oga` (Opus) — `llm-client` should own the `ffmpeg` conversion step, since STT lives there.
