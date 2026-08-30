# Cadence Implementation Plan

## Goals

Implement smart multi-intent task/timesheet input while preserving Telegram-first registration, adding an editable monthly timesheet, making settings user-scoped, and isolating Jira and Excel functionality into independent services.

## Current Status (2026-08-31)

Completed and verified with all services running via Docker Compose:

- Migration system and v2 schema, including an additive migration for existing volumes.
- Category, project, timesheet, comment, and status REST APIs with user ownership checks.
- Default category seeding on Telegram registration.
- 15-minute rounding and monthly summary rollups.
- Independent Jira-sync and export service scaffolds.
- Repeatable live smoke test: `npm run test:live`.
- Telegram HTTP client URL logging reduced to prevent bot-token leakage.
- Security foundation: encrypted-credential utility, production secret guard, secure cookie configuration, OTP randomness/throttling, SSE replay IDs, cascade ownership validation, and application healthchecks.

Current completion: Phases 0-6 are implemented in the current v2 worktree, including the initial multi-intent vertical slice, timesheet UI, settings, export service, and security foundation. Phase 7 Jira validation, import, incremental sync, scheduling, and explicit comment push are implemented behind the optional `jira` profile but remain under development and require live Atlassian verification. Phase 8 is intentionally deferred.

Known debt: rotate the Telegram token exposed in pre-fix container logs; address remaining npm audit findings; Jira integration remains optional, under active development, and may fail until verified against a live Atlassian site.

## Architecture Completion Plan (2026-08-31)

This is the single execution plan for closing the remaining architecture gaps. Work is grouped by service so each release commit can contain files belonging to one service only.

1. **cadence-backend**: enforce per-user LLM settings during extraction; remove the legacy task-writing LLM path; support Telegram pending-bundle answer/edit actions; implement Jira comment push, incremental imports, and timezone-aware scheduled sync; retain ownership checks and transactional pending execution.
2. **cadence-llm-client**: make `/extract` accept per-request provider/model/base URL/key overrides with environment fallbacks; keep Whisper instance-wide; retire the legacy `/process` write endpoint so this service never mutates Cadence data.
3. **cadence-bot**: add Telegram answer/edit interactions for pending bundles and preserve confirmation/discard behavior. Jira remains optional and isolated.
4. **cadence-frontend**: expose per-user settings and pending-bundle editing/clarification; show the Jira development disclaimer and retain manual-form fallbacks when AI or integrations fail.
5. **cadence-jira-sync**: implement paginated incremental issue synchronization and explicit Jira Cloud comment push. This service is optional, runs only with the `jira` Compose profile, and may fail during development without affecting core task management.
6. **cadence-export**: retain stateless, bearer-protected XLSX generation with numeric Excel durations and category filtering.
7. **cadence-infra**: stop publishing PostgreSQL, RabbitMQ, and Redis data ports by default; provide an explicit development-port Compose overlay and document the optional Jira profile.
8. **documentation and repository hygiene**: synchronize architecture/setup documentation; add Jira development disclaimers; exclude `.env`, benchmark state containing JWTs, `node_modules`, and generated artifacts while retaining source, tests, fixtures, benchmark reports, and design documents.
9. **verification and release**: run JavaScript syntax checks, Python compilation, frontend build, Compose configuration validation, staged secret/artifact scans, and live smoke tests where services are available. Create separate service-scoped commits with proper messages, review the complete commit series, then push the current branch to `origin`.

## Next Steps - Execution Order

### Step 1: Complete Phase 0 leftovers - completed

- Add `ENCRYPTION_KEY` and local Ollama defaults (`ollama`, `ornith:9b`, and the host URL) to environment templates and Compose.
- Add AES-256-GCM encryption/decryption helpers for user LLM and Jira credentials.
- Add healthchecks for application services.
- Add production secret validation.
- Remove the obsolete schema startup path after migration verification.

### Step 2: Security bundle - completed

- Replace OTP `Math.random()` with `crypto.randomInt()`.
- Add OTP request throttling and reset failed-attempt counters when issuing a new code.
- Make cookie security configurable and remove the JWT from the verify response body.
- Add SSE event IDs and `Last-Event-ID` replay filtering.
- Validate task ownership in priority cascading and all MCP mutations.
- Rotate the Telegram token exposed in pre-fix logs.

### Step 3: Phase 2 - Intent pipeline and confirmation - partial

- Convert the LLM client to extraction-only multi-intent output.
- Implement task/category/project matching, time normalization, activity-day estimation, and pending confirmation bundles.
- Add Telegram and web confirmation, editing, clarification, and discard flows.
- Keep each pending bundle independently addressable and idempotent.

### Step 4: Phases 3 and 4 - Timesheet grid, admin panel, and web input - partial

- Complete approval editing, category/project selection in all forms, and richer voice-input error handling.

### Step 5: Phase 6 - Excel export service - partial

- Add configurable category selection, weekly matrix totals, and export regression tests.

### Step 6: Phase 7 - Jira synchronization service - deferred

- Jira is disabled from the default Compose startup and runs only with the `jira` profile.
- Start it later with `docker compose --profile jira up --build cadence-jira-sync` after Atlassian administrator approval and MCP capability verification.

### Step 7: Documentation and release hygiene

- Synchronize README, setup guide, and landing documentation.
- Resolve npm audit findings where safe.
- Remove the obsolete Compose `version` field.
- Keep user linking deferred until the collaboration model is finalized.

## Phase 0: Foundation

1. Replace startup `schema.sql` execution with `node-pg-migrate`.
2. Add a fresh baseline schema and migration scripts for all v2 tables.
3. Enable `pg_trgm` for task reference matching.
4. Add `ENCRYPTION_KEY`, `DEFAULT_LLM_PROVIDER=ollama`, `DEFAULT_LLM_MODEL=ornith:9b`, and host Ollama configuration to environment templates.
5. Create independent `cadence-jira-sync` and `cadence-export` service skeletons with Dockerfiles, health endpoints, bearer authentication, and no database credentials.
6. Add Compose healthchecks and internal-only networking for the new services.

Verification: migrations run idempotently; all containers start; service health endpoints respond; Ollama is reachable from the LLM container.

## Phase 1: Data Model and Backend Primitives

1. Add categories, projects, task fields, links, tags, comments, events, timesheet entries, pending bundles, per-user LLM settings, Jira settings, and sync logs.
2. Seed Personal, Family, Office, and Freelance when a user registers.
3. Add category/project/timesheet CRUD and monthly summary SQL.
4. Extend task CRUD and filters.
5. Add `log_time`, `create_timesheet_entry`, `add_comment`, and `set_status` business operations.
6. Set `started_at` when entering `in_progress` and `completed_at` when entering `done`.
7. Apply ownership checks to every task mutation, including MCP operations.
8. Apply 15-minute duration rounding at write time.

Files to change/create include `src/migrations/*`, `src/controllers/categoryController.js`, `projectController.js`, `timesheetController.js`, `src/mcp/tools.js`, `src/mcp/server.js`, routes in `src/app.js`, and shared validation utilities.

Verification: cross-user access is rejected; category/project relationships are enforced; timesheet summaries equal stored entries; task duration equals linked entry totals.

## Phase 2: Intent Pipeline and Confirmation

1. Change `cadence-llm-client` from direct MCP writes to extraction-only `/extract`.
2. Add Pydantic models for multi-intent responses and strict provider output validation.
3. Add multi-intent prompt examples for task creation, time logging, completion, comments, blocked status, meetings, category inference, and multiple projects.
4. Pass per-user LLM settings to the LLM client. Keep Whisper model/provider instance-wide.
5. Implement backend reference resolution, category/project resolution, time parsing, activity-day estimation, weekend confirmation, and question generation.
6. Persist independent pending bundles with idempotent confirm/discard transitions.
7. Add REST and SSE pending-bundle APIs.
8. Add RabbitMQ `process_input` and `intent_action` message contracts.
9. Update bot confirmation keyboards and web approval cards.

Verification scenarios: multi-task voice note; task plus time plus comment; ambiguous title; no task match; missing duration; weekend work; explicit overtime; simultaneous pending bundles; approval from the opposite channel.

## Phase 3: Timesheet Calendar

1. Build month navigation and editable day cells.
2. Show daily totals against the user's 8-hour target.
3. Show weekend, over-target, under-target, project, and category indicators.
4. Add day editor for task-linked and standalone entries.
5. Add category/project filters and monthly summaries.
6. Add `/timesheet` guided Telegram form.

Verification: entries from Telegram and web appear in the same month; edits update totals immediately; ad-hoc meetings are supported.

## Phase 4: Admin Panel and Web Input

1. Add profile and linked Telegram identity display.
2. Add timezone, hours/day, working days, and rounding settings.
3. Add category/project management.
4. Add per-user LLM provider/model/base URL/key settings.
5. Add provider test connection; default Ollama model is `ornith:9b`.
6. Add browser MediaRecorder voice input.
7. Route web voice, smart text, and structured forms through the same intent/approval engine.

Verification: provider switching works; invalid provider settings fail safely; API keys are encrypted; web voice creates a pending bundle; manual forms remain available when LLM is down.

## Phase 5: Comments and Status Flow

1. Add task activity timeline and comment thread to web task details.
2. Add Telegram task detail comments/status controls.
3. Support comments containing work duration; create linked timesheet entry.
4. Implement blocked, on-hold, in-review, cancelled, and other validated transitions.
5. Extend notifications and SSE events.

Verification: “worked 3 hours on X and got blocked” produces a comment, rounded timesheet entry, status change, activity event, and both-channel notification.

## Phase 6: Excel Export Service

1. Implement backend export-data internal endpoint.
2. Implement `cadence-export` with ExcelJS and `/generate`.
3. Generate the agreed Timesheet and Summary sheets.
4. Add month/category selection in the frontend.
5. Stream the generated file without storing source data in the export service.

Verification: category filtering, daily/monthly totals, summaries, 15-minute durations, task references, and service-down isolation.

## Phase 7: Jira Service

1. Implement `cadence-jira-sync` validation, project discovery, import, incremental sync, and comment push endpoints.
2. Add encrypted per-user Jira connection settings.
3. Add setup wizard with project mapping and optional JQL.
4. Add initial sync and optional scheduled sync in user timezone.
5. Map Jira issue statuses and preserve Jira issue keys/links.
6. Add sync status/history and explicit per-comment push.

Verification: initial import, repeat import without duplicates, linked task updates, scheduled sync, disabled comment push, token redaction, and failure isolation.

## Phase 8: Future User Linking

Defer shared ownership and user linking. Reserve design space for task assignees, roles, permissions, mentions, and organization boundaries.

## Cross-Cutting Quality

- Add unit tests for duration parsing, rounding, status transitions, ownership, matching, and auto-estimation.
- Add API tests for all user-scoped resources.
- Add integration tests using PostgreSQL, RabbitMQ, and Redis containers.
- Add end-to-end tests for Telegram/web confirmation convergence.
- Keep service contracts versioned and documented.
- Update README, setup guide, and landing documentation after implementation.

## Definition of Done

The first release is complete when a user can register through Telegram, create tasks or timesheet entries using voice/text/forms on Telegram or web, review and confirm multi-intent proposals, edit monthly time, manage personal/work categories, use local Ollama by default, export a category-filtered monthly workbook, and optionally import Jira issues without Jira or export failures affecting core task management.
