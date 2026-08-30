# Cadence — Voice-First Intelligent Task Management System

**Cadence** is an event-driven, microservices-based voice task manager with automated AI priority cascading, intelligent due-date milestone notifications, and Model Context Protocol (MCP) tooling integration.

---

## 🌟 Key Features

- **🎙️ Dual Task Creation Flows**: Submit voice memos (automatic Whisper STT + LLM parsing) or use an interactive step-by-step guided text entry form.
- **⚡ 100% Offline / Self-Hosted AI Stack**: Support for local speech-to-text via open-source `faster-whisper` and local LLM extraction via Ollama. Cloud APIs (OpenAI & Anthropic) are also fully supported.
- **🧠 Model Context Protocol (MCP) Tool Integration**: Direct execution of MCP tools (`create_task`, `update_task`, `list_tasks`, `complete_task`, `delete_task`, `cascade_priority`).
- **🔺 Dynamic Priority Cascading**: When a high-priority task is added, the system automatically evaluates priority overflow and demotes excess non-urgent high-priority items.
- **⏰ Smart Re-firing Due Date Reminders**: Automated background reminders at `-24h`, `-12h`, `-4h`, `-1h`, and hourly post-due alerts. Reminders dynamically reset if due dates are updated.
- **📊 Real-Time Web Frontend & Telegram Bot**: Synchronized task state across a React web SPA (via SSE) and an interactive Telegram bot with inline keyboard pagination & task editing.

> **Jira development disclaimer:** Jira integration is optional and under active development. It may fail until verified against a live Atlassian site, and it is isolated from core task management. Enable it only with the Compose `jira` profile.

---

## 🏗️ System Architecture

```
                                    ┌───────────────────────┐
                                    │     Telegram Bot      │
                                    │     (cadence-bot)     │
                                    └───────────┬───────────┘
                                                │
                                    RabbitMQ (bot-inbound / bot-outbound)
                                                │
┌───────────────────────┐           ┌───────────▼───────────┐           ┌───────────────────────┐
│     React Web SPA     │◄───SSE───►│    Node.js Backend    │◄───HTTP──►│   FastAPI LLM Client  │
│  (cadence-frontend)   │◄──REST───►│   (cadence-backend)   │           │ (cadence-llm-client)  │
└───────────────────────┘           └───────────┬───────────┘           └───────────┬───────────┘
                                                │                                   │
                                      ┌─────────┴─────────┐               ┌─────────┴─────────┐
                                      │ PostgreSQL / Redis│               │ Faster-Whisper /  │
                                      └───────────────────┘               │ OpenAI / Ollama   │
                                                                          └───────────────────┘
```

---

## 📦 Services Directory Structure

```
Cadence/
├── cadence-backend/        # Express API, MCP Server, PostgreSQL Pool, SSE, Queue Consumer, Cron
├── cadence-bot/            # Python Telegram Bot (python-telegram-bot + RabbitMQ listener)
├── cadence-frontend/       # React SPA (Vite + CSS Modules + SSE notifications feed)
├── cadence-infra/          # Docker Compose setup, network definitions, environment templates
├── cadence-llm-client/     # FastAPI service for Whisper STT (cloud/local) & LLM extraction
├── cadence-jira-sync/      # Optional stateless Jira Cloud adapter
├── cadence-export/         # Stateless XLSX export worker
├── cadence-landing/        # Public marketing and documentation site
└── cadence-benchmark/      # Benchmark harness and fixtures
```

---

## ⚡ Getting Started

> 📖 **Full From-Scratch Setup Guide**: See [STEPS.md](file:///Users/anurag/Workspace/Cadence/STEPS.md) for step-by-step instructions.

### Prerequisites

- [Docker Desktop](https://www.docker.com/) (with Docker Compose v2+)
- Telegram Bot Token from [@BotFather](https://t.me/botfather)

### Quick Setup

1. **Clone & Configure Environment**:
   ```bash
   cd cadence-infra
   cp .env.example .env
   ```

2. **Edit `.env` Configuration**:
   ```env
   TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
   
   # For 100% Offline AI Stack:
   STT_PROVIDER=local       # local (faster-whisper) | openai (cloud)
   WHISPER_MODEL=base      # tiny | base | small | medium | large-v3-turbo
   LLM_PROVIDER=ollama      # ollama | openai | anthropic
   OLLAMA_BASE_URL=http://host.docker.internal:11434
   ```

3. **Build and Run All Services**:
   ```bash
   docker-compose up --build
   ```

4. **Access Applications**:
   - **Web Dashboard**: `http://localhost:3000`
   - **Backend API**: `http://localhost:3001`
   - **RabbitMQ Management**: `http://localhost:15672` (User: `cadence_mq` / Pass: `cadence_mq_password`)
   - **LLM Gateway**: `http://localhost:8000/health`

---

## 🤖 AI Provider Matrix

| Mode | Speech-to-Text (STT) | Structured LLM Extraction | Internet Required? | API Key Needed? |
|---|---|---|---|---|
| **100% Offline (Local)** | `faster-whisper` (`STT_PROVIDER=local`) | Ollama (`LLM_PROVIDER=ollama`) | ❌ No | ❌ No |
| **Cloud OpenAI** | OpenAI Whisper (`STT_PROVIDER=openai`) | OpenAI GPT-4o (`LLM_PROVIDER=openai`) | ✅ Yes | ✅ `OPENAI_API_KEY` |
| **Cloud Anthropic** | OpenAI Whisper (`STT_PROVIDER=openai`) | Anthropic Claude (`LLM_PROVIDER=anthropic`) | ✅ Yes | ✅ `ANTHROPIC_API_KEY` |

---

## 💬 Telegram Bot Usage

- `/start` — Register user account & verify setup
- `/new` — Choose between **🎤 Voice Memo** or **📝 Guided Step-by-Step Form**
- `/list` — Display paginated top-5 task list ordered by priority & due date with inline buttons to:
  - 🔍 View Task Details
  - ✅ Mark Complete
  - ✏️ Edit Title, Content, Due Date, or Priority
- **Direct Voice Notes**: Simply drop any voice note directly into the chat to auto-create a task!

---

## 🔐 Environment Variables

| Variable | Default | Description |
|---|---|---|
| `STT_PROVIDER` | `local` | Speech-to-Text provider (`local` / `openai`) |
| `WHISPER_MODEL` | `base` | Model size for faster-whisper (`base`, `small`, `medium`) |
| `LLM_PROVIDER` | `openai` | LLM extraction provider (`openai`, `anthropic`, `ollama`) |
| `TELEGRAM_BOT_TOKEN` | — | Token from Telegram BotFather |
| `INTERNAL_API_SECRET`| `internal_secret_key_123` | Security secret between microservices |
| `MCP_BEARER_TOKEN` | `mcp_secret_token_123` | Token for MCP tool endpoints |
| `JWT_SECRET` | `jwt_secret_key_123` | Token signing key for Web SPA authentication |
