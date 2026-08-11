# Cadence Infrastructure Stack (`cadence-infra`)

The **cadence-infra** repository contains the Docker Compose orchestration manifests, environment templates, healthcheck dependencies, networking topology, and volume specifications for launching Cadence.

---

## 🏗️ Docker Container Network Topology

```
                                    ┌───────────────────────┐
                                    │    cadence-frontend   │ (Port 3000)
                                    └───────────┬───────────┘
                                                │
                                    ┌───────────▼───────────┐
                                    │    cadence-landing    │ (Port 3002)
                                    └───────────┬───────────┘
                                                │
┌───────────────────────┐           ┌───────────▼───────────┐           ┌───────────────────────┐
│     cadence-bot       │◄─RabbitMQ►│    cadence-backend    │◄───HTTP──►│   cadence-llm-client  │
│   (Telegram Bot)      │           │   (Port 3001)         │           │   (Port 8000)         │
└───────────────────────┘           └───────────┬───────────┘           └───────────────────────┘
                                                │
                                      ┌─────────┴─────────┐
                                      │ postgres / redis  │
                                      └───────────────────┘
```

---

## 📦 Container Services & Exposed Ports

| Container Name | Service | Internal Port | Host Port | Healthcheck |
|---|---|---|---|---|
| `cadence-postgres` | PostgreSQL 16 DB | `5432` | `5432` | `pg_isready` |
| `cadence-redis` | Redis 7 Pub/Sub | `6379` | `6379` | `redis-cli ping` |
| `cadence-rabbitmq` | RabbitMQ 3 Management | `5672` / `15672` | `5672` / `15672` | `rabbitmq-diagnostics ping` |
| `cadence-backend` | Express Orchestrator | `3001` | `3001` | `GET /health` |
| `cadence-llm-client` | FastAPI LLM Gateway | `8000` | `8000` | `GET /health` |
| `cadence-bot` | Telegram Bot Worker | — | — | Process check |
| `cadence-frontend` | React SPA (Nginx) | `3000` | `3000` | `GET /` |
| `cadence-landing` | SEO Product & Docs SPA | `3002` | `3002` | `GET /` |

---

## 🚀 Execution Commands

```bash
# 1. Enter infrastructure directory
cd cadence-infra

# 2. Setup environment configuration file
cp .env.example .env

# 3. Build and launch all container services
docker-compose up --build

# 4. Tear down containers and volumes
docker-compose down -v
```

---

## 🐛 Issues & Contributions

Found a bug or issue specific to the Docker infrastructure stack? Submit an issue at:  
👉 **[cadence-infra Issues Tracker](https://github.com/your-org/cadence-infra/issues)**

---

## 📄 License
This repository is open-source software licensed under the [MIT License](LICENSE).
