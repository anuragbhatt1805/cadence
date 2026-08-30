# cadence-jira-sync

Optional, stateless Jira Cloud adapter for Cadence. Every request supplies the Jira site and API credentials; this service does not persist credentials, issues, sync cursors, or application data and has no database configuration.

## Architecture

```mermaid
flowchart LR
  BE[cadence-backend] -->|Bearer HTTP| API[Jira adapter]
  API -->|REST v3| JC[Jira Cloud]
  API --> V[Validate / projects]
  API --> S[Paginated incremental sync]
  API --> C[Explicit comment push]
```

## Development disclaimer

This adapter is a development integration, not a production-ready Jira synchronization system. It sends user-supplied Jira credentials to Jira Cloud for each request, has no durable sync state or retry queue, and does not replace Jira/Cadence authorization, auditing, or secret-management controls. Run it only behind the Cadence internal bearer-auth boundary and use HTTPS in deployed environments.

All routes except `GET /health` require `Authorization: Bearer $INTERNAL_API_SECRET`:

- `POST /validate`, `POST /projects`, and `POST /issues` retain their existing behavior.
- `POST /sync` accepts `site_url`, `email`, `api_token`, optional `jql`, and optional `updated_since`; it fetches all matching issues page by page.
- `POST /push-comment` accepts those credentials plus `issue_key` and `comment`; it posts the comment to Jira REST v3 as ADF.

Run locally with `INTERNAL_API_SECRET=dev-secret npm start`.
