# Cadence Product and Technical Design

## Domain Model

### Categories and Projects

Categories are user-owned life/work areas. New users receive `Personal`, `Family`, `Office`, and `Freelance`. Users can add, rename, archive, and color categories. Projects belong to one category and are optional on tasks and timesheet entries.

The same model supports personal tasks, company work, freelance work, family activities, and meetings without requiring another application. Export requests explicitly select the month and category/categories to include.

### Tasks

Tasks contain title, description, due date, priority, status, category, optional project, tags, links, comments, source, and raw transcript. Priority defaults to `medium` and changes only when explicitly stated. Statuses are `pending`, `in_progress`, `blocked`, `on_hold`, `in_review`, `done`, and `cancelled`.

Task duration is calculated from linked timesheet entries. `started_at` and `completed_at` support activity tracking and estimation but are not themselves billable time.

### Timesheet Entries

An entry contains date, rounded duration in minutes, title, description, category, optional project, optional task, and source. Entries may represent task work or standalone activities such as meetings. Duration is rounded to the nearest 15 minutes on save. Default work settings are 8 hours/day and Monday-Friday.

## Database

The backend owns a migration-based PostgreSQL schema. The initial implementation may replace the pre-release schema, but all subsequent changes must be versioned migrations.

Required tables:

- `users`: Telegram identity, display name, timezone, working days, daily hours, rounding preference.
- `llm_settings`: per-user provider, model, base URL, and encrypted API key.
- `categories`: user-owned category definitions.
- `projects`: user-owned projects under categories.
- `tasks`: task records and Jira linkage.
- `task_links`: URL and optional label.
- `task_comments`: task discussion and optional work-duration metadata.
- `timesheet_entries`: task-linked or standalone time records.
- `task_events`: status/comment/activity history used by the time estimator.
- `pending_intents`: durable confirmation bundles with JSON intent payloads and expiry.
- `jira_connections`: encrypted per-user Jira Cloud credentials and sync settings.
- `jira_sync_log`: import/sync audit history.
- `notifications`: Telegram/SSE notification history.
- `priority_cascade_log`: priority change audit.
- `task_reminder_log`: reminder de-duplication by due-date snapshot.

All foreign-key access must include `user_id` ownership checks. Jira issue keys are unique per user to prevent duplicate imports.

## Intent Extraction

The LLM client returns strict JSON, not database mutations:

```json
{
  "transcript": "...",
  "intents": [
    {
      "type": "log_time",
      "task_ref": "quarterly report",
      "date": "2026-08-21",
      "minutes": 180,
      "category": "Office",
      "project": "Project Phoenix",
      "description": "Prepared findings"
    }
  ],
  "questions": []
}
```

Supported intent types are `create_task`, `log_time`, `create_timesheet_entry`, `complete_task`, `update_status`, and `add_comment`.

One message can produce multiple intents across multiple categories and projects. Future language tends to create tasks; past-tense duration tends to log time; completion language updates a task; blocked language updates status and creates a comment. These are guidance rules, not substitutes for confirmation.

## Reference Resolution

The backend resolves task references against the authenticated user's active tasks. Matching prefers the same project and uses normalized title similarity with an 80% threshold. One match is linked automatically. Multiple matches are presented for selection. No match is shown during approval as “No task found; create a new task?”

Categories and projects are resolved similarly. Unresolved values are questions in the approval bundle.

## Time Rules

- Explicit duration always wins.
- Multiple explicit durations create separate entries.
- A task mentioned on a day without duration may ask for duration during approval.
- A day with no task activity is never counted and never queried.
- Auto-estimation uses activity-signal days between start and completion.
- Default estimates cap at 8 hours/day and skip weekends.
- Weekend work is included only after confirmation.
- More than 8 hours is accepted only when explicitly stated.
- All saved durations round to the nearest 15 minutes.
- User timezone controls dates and working-day boundaries.

## Confirmation Bundles

AI actions are stored as a `pending_intents` bundle before execution. The bundle contains the source, transcript, normalized intents, questions, Telegram correlation data, status, and expiry.

The lifecycle is `pending -> approved`, `pending -> discarded`, or `pending -> expired`. Each bundle is independent. Telegram and web operate on the same bundle ID, and the first successful action wins with an idempotent state transition.

Approval supports:

- confirm all
- edit an individual intent field
- answer a missing-duration or ambiguous-reference question
- discard all

## REST API Additions

- `/api/input/process`: submit text or `audio_b64` for smart interpretation.
- `/api/pending`: list and manage confirmation bundles.
- `/api/categories` and `/api/projects`: scoped CRUD.
- `/api/timesheet/entries`: scoped CRUD.
- `/api/timesheet/summary`: monthly day/project/category totals.
- `/api/tasks/:id/comments`: comment CRUD.
- `/api/tasks/:id/status`: validated status transition.
- `/api/settings/profile`, `/api/settings/work`, `/api/settings/llm`.
- `/api/settings/llm/test`: provider/model connection test.
- `/api/jira/*`: connection, project discovery, manual sync, status.
- `/api/timesheet/export`: month/category filtered XLSX download.

Existing task endpoints remain but gain category, project, tags, links, statuses, and ownership enforcement.

## Telegram UX

- Direct voice notes use the smart pipeline.
- Direct text messages use the smart pipeline.
- `/new` provides a guided task form.
- `/timesheet` provides a guided timesheet form.
- Confirmation messages use inline buttons and a bundle ID.
- Pending intents support per-field edits and free-text corrections.
- `/pending` lists unresolved bundles.

## Web UX

The authenticated shell has Dashboard, Timesheet, Approvals, and Admin areas.

- Dashboard: task filters, category/project/status, tags, links, comments, activity, and status controls.
- Timesheet: editable calendar month grid, day totals, project/category summaries, weekend indicators, and ad-hoc entry editor.
- Approvals: cross-channel pending bundle review and confirmation.
- Admin: profile, timezone, work schedule, categories, projects, LLM settings, test connection, and Jira setup.
- Input modal: voice recording, smart text, and structured forms.

## Excel Export

`cadence-export` generates one workbook for a selected calendar month and category/category set.

Sheet `Timesheet` contains `Date`, `Day`, `Category`, `Project`, `Description`, `Hours (h:mm)`, and `Task Ref`, grouped by date with daily subtotals and a monthly total.

Sheet `Summary` contains project totals, category totals, a day-by-project matrix, total hours, equivalent days, and equivalent weeks.

Only timesheet entries are exported. Task-linked entries include task references; standalone meeting/personal entries are exported when their category is selected.

## Jira Cloud

`cadence-jira-sync` is an optional service and is currently deferred until Atlassian administrator approval enables the required Rovo MCP Jira tools. It will later handle Jira Cloud operations through MCP rather than custom Jira REST calls. The user supplies a Jira site, email, and token; initial setup discovers projects, maps them to Cadence categories/projects, and imports assigned issues. Re-sync updates linked tasks by Jira issue key and never duplicates them.

Regular synchronization is optional and runs at a user-selected time in the user's timezone. Comments are not imported initially. Comment push is disabled by default and requires both the master setting and an explicit per-comment action.

## Deferred Collaboration

User linking is intentionally deferred. Future schema can add `task_assignees`, roles, shared-task permissions, and notification routing without changing the owner model.
