# `cadence-landing`

Public React/Vite product landing page and documentation hub. It is static content and does not call backend, database, queue, or integration services.

## Architecture

```mermaid
flowchart LR
  V[Visitor] --> N[Nginx static server]
  N --> SPA[React landing SPA]
  SPA --> DOCS[Product and setup documentation]
  SPA --> LINKS[Links to Cadence services and repository]
```

## Development

```bash
npm install
npm run dev
npm run build
```

The Compose deployment serves this site on port `3002`.
