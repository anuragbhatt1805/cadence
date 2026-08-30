# `cadence-infra`

Docker Compose deployment for the complete Cadence system and its infrastructure dependencies.

## Architecture

```mermaid
flowchart TB
  NET[cadence-net internal bridge]
  PG[(PostgreSQL 16)] --- NET
  MQ[RabbitMQ] --- NET
  R[(Redis)] --- NET
  BE[cadence-backend] --- NET
  BOT[cadence-bot] --- NET
  LLM[cadence-llm-client] --- NET
  FE[cadence-frontend] --- NET
  LAND[cadence-landing] --- NET
  EXP[cadence-export] --- NET
  JIRA[cadence-jira-sync optional profile] --- NET
```

The base Compose file publishes only application web ports. PostgreSQL, RabbitMQ, and Redis data ports are internal. For local administration use:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev-ports.yml up --build
```

Jira is optional, under active development, and may fail without affecting core task management:

```bash
docker compose --profile jira up --build cadence-jira-sync
```

## Development

```bash
cp .env.example .env
docker compose config
docker compose up --build
```
