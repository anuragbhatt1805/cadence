# Cadence Backend Orchestrator (`cadence-backend`)

The **cadence-backend** microservice serves as the central API orchestrator, Model Context Protocol (MCP) tool provider, queue listener, database manager, and event notification hub for the Cadence system.

---

## 🏗️ Component Architecture

```
                                  ┌────────────────────────┐
                                  │      RabbitMQ Queue    │
                                  │ (bot-inbound/outbound) │
                                  └───────────┬────────────┘
                                              │
┌───────────────────────┐         ┌───────────▼────────────┐         ┌───────────────────────┐
│     React Web SPA     │◄─REST──►│     Express API        │◄─HTTP──►│   FastAPI LLM Client  │
│  (cadence-frontend)   │◄─SSE───┤   (cadence-backend)    │         │ (cadence-llm-client)  │
└───────────────────────┘         └───────────┬────────────┘         └───────────────────────┘
                                              │
                                    ┌─────────┴─────────┐
                                    │ PostgreSQL / Redis│
                                    └───────────────────┘
```

---

## 🚀 Key Features

- **MCP Tools Implementation**: Native tools for `create_task`, `update_task`, `list_tasks`, `complete_task`, `delete_task`, and `cascade_priority`.
- **Dynamic Priority Cascading**: Automatically detects high-priority task overload (>3 active items) and demotes excess items to medium priority with audit logging.
- **Smart Due-Date Milestone Cron**: Automated background cron running every 5 minutes to deliver reminders at `-24h`, `-12h`, `-4h`, `-1h`, and hourly post-due alerts (`task_reminder_log` deduplicated).
- **Real-Time Notification Pipeline**: Redis Pub/Sub buffer feeding Server-Sent Events (SSE) to web clients and Telegram bot outbound dispatching.
- **Security & Rate Limiting**: Cookie-based JWT authentication and Redis-backed OTP rate-limiting (max 5 failed attempts per 10 min window).

---

## 🛠️ Environment Variables

| Variable | Default Value | Description |
|---|---|---|
| `PORT` | `3001` | Express server port |
| `POSTGRES_DB` | `cadence_db` | PostgreSQL database name |
| `POSTGRES_USER` | `cadence_user` | PostgreSQL username |
| `POSTGRES_PASSWORD` | `cadence_password` | PostgreSQL password |
| `POSTGRES_HOST` | `postgres` | PostgreSQL host |
| `REDIS_URL` | `redis://redis:6379` | Redis connection URL |
| `RABBITMQ_URL` | `amqp://guest:guest@rabbitmq:5672` | RabbitMQ connection URL |
| `LLM_CLIENT_URL` | `http://cadence-llm-client:8000` | FastAPI LLM client endpoint |
| `INTERNAL_API_SECRET` | `cadence_internal_secret` | Secret for internal inter-service auth |
| `JWT_SECRET` | `cadence_jwt_secret` | Secret for user session JWT cookies |

---

## 🔧 Local Development & Testing

```bash
# Install dependencies
npm install

# Check syntax
npm run check # or node --check src/server.js

# Start in development mode
npm run dev
```

---

## 🐛 Issues & Contributions

Found a bug or issue specific to the backend service? Submit an issue at:  
👉 **[cadence-backend Issues Tracker](https://github.com/your-org/cadence-backend/issues)**

---

## 📄 License
This microservice is open-source software licensed under the [MIT License](LICENSE).
