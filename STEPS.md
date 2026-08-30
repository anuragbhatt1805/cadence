# Cadence — Complete From-Scratch Setup & Usage Guide (`STEPS.md`)

This guide provides step-by-step instructions for installing, configuring, running, and using **Cadence** from scratch.

---

## 📋 Prerequisites

Before starting, ensure you have installed:

1. **[Docker Desktop](https://www.docker.com/)** (with Docker Compose v2+)
2. **[Telegram App](https://telegram.org/)** on your phone or desktop
3. *(Optional for Offline AI)* **[Ollama](https://ollama.com/)** installed locally on your host machine

---

## 🤖 Step 1: Create a Telegram Bot

1. Open Telegram and search for **[@BotFather](https://t.me/botfather)**.
2. Send the `/newbot` command.
3. Follow the prompts to set a name and username for your bot (e.g., `MyCadenceBot`).
4. Copy the generated **HTTP API Token** (looks like `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`).

---

## ⚙️ Step 2: Configure Environment Variables

1. Open your terminal and navigate to the `cadence-infra` directory:
   ```bash
   cd /Users/anurag/Workspace/Cadence/cadence-infra
   ```

2. Create your `.env` file from the provided template:
   ```bash
   cp .env.example .env
   ```

3. Open `.env` in your text editor and paste your Telegram bot token:
   ```env
   TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
   ```

4. Choose your **AI Provider** stack:

   #### 🔹 Option A: 100% Offline (Local faster-whisper + Local Ollama)
   ```env
   STT_PROVIDER=local
   WHISPER_MODEL=base
   
   LLM_PROVIDER=ollama
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_MODEL=llama3      # or llama3.2:1b | qwen2.5:3b | mistral
   ```

   #### 🔹 Option B: Cloud OpenAI (Whisper API + GPT-4o-mini)
   ```env
   STT_PROVIDER=openai
   LLM_PROVIDER=openai
   OPENAI_MODEL=gpt-4o-mini
   OPENAI_API_KEY=sk-proj-your_openai_api_key_here
   ```

   #### 🔹 Option C: Cloud Anthropic (Whisper API + Claude 3.5 Sonnet)
   ```env
   STT_PROVIDER=openai
   LLM_PROVIDER=anthropic
   ANTHROPIC_MODEL=claude-3-5-sonnet-20240620
   OPENAI_API_KEY=sk-proj-your_openai_api_key_here
   ANTHROPIC_API_KEY=sk-ant-your_anthropic_api_key_here
   ```

---

## 🦙 Step 3: (If using Ollama) Pull Local Model

If you selected `LLM_PROVIDER=ollama` in Step 2, ensure Ollama is running on your host machine and pull your desired model:

```bash
# Start Ollama service (if not already running)
ollama serve

# Pull your chosen model matching OLLAMA_MODEL in .env
ollama pull llama3
# (or for ultra-fast light responses: ollama pull llama3.2:1b)
```

> ⚠️ **Note**: Cadence validates model availability during boot. If `OLLAMA_MODEL` is not downloaded or Ollama is not running, the application will fail to start and print a clear error log.

---

## 🚀 Step 4: Launch All Services

From the `cadence-infra` directory, build and launch all 5 microservice containers:

```bash
cd /Users/anurag/Workspace/Cadence/cadence-infra
docker-compose up --build
```

Jira is optional and under active development; it may fail against an unverified Atlassian setup and does not affect core task management. Start it separately only when configured:

```bash
docker compose --profile jira up --build cadence-jira-sync
```

For local infrastructure administration, add the development port overlay:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev-ports.yml up --build
```

You should see logs for all 5 services starting up:
- `cadence-postgres` (PostgreSQL 16 DB + Schema init)
- `cadence-rabbitmq` (AMQP message broker + Management UI)
- `cadence-redis` (Pub/Sub & SSE event buffer)
- `cadence-backend` (Node.js REST API, MCP tool server, Queue listener, Cron)
- `cadence-llm-client` (FastAPI Whisper STT gateway + LLM task extractor)
- `cadence-bot` (Telegram Bot polling service)
- `cadence-frontend` (Nginx + React SPA dashboard)

---

## 📱 Step 5: Register & Use Telegram Bot

1. Open Telegram and search for your bot username (e.g. `@MyCadenceBot`).
2. Press **Start** or send `/start`.
3. The bot will reply:
   > *"👋 Welcome! Cadence is ready. Send a voice memo or tap /new to create a task."*

### Ways to Create Tasks on Telegram:

- **🎙️ Send a Direct Voice Note**: Hold the mic button in Telegram, record your task (e.g. *"Remind me to submit project report by tomorrow at 4pm high priority"*), and send it. Cadence will automatically transcribe, extract, and save the task!
- **📝 Guided Interactive Form**: Send `/new` and follow the step-by-step button prompts (Title, Details, Due Date, Priority).

### Managing Tasks on Telegram:
- Send `/list` to view your task list with inline action buttons:
  - 🔍 **View Details**
  - ✅ **Mark Complete**
  - ✏️ **Edit** Title, Content, Due Date, or Priority
  - ⬅️ ➡️ **Pagination** buttons

---

## 💻 Step 6: Log In to the Web Dashboard

1. Open your web browser and go to:
   ```
   http://localhost:3000
   ```

2. Enter your Telegram username (e.g. `john_doe` without `@`) and click **Send Code via Echo**.

3. Check your Telegram chat with your bot! You will receive a 6-digit login code:
   > *"🔑 Your Cadence web login code is: 123456 (Expires in 5 minutes)"*

4. Enter the 6-digit code on the web dashboard to complete login.

5. **Real-Time Synchronized Task Dashboard**:
   - You can view, create, edit, filter, and complete tasks directly from the web SPA.
   - Any voice memo or task update made via Telegram **instantly refreshes your web dashboard in real-time** via Server-Sent Events (SSE)!

---

## 🔍 Management & Useful URL Links

| Resource | URL | Credentials / Notes |
|---|---|---|
| **Web SPA Dashboard** | `http://localhost:3000` | Login via Telegram OTP code |
| **Backend REST API** | `http://localhost:3001/health` | Node.js Orchestrator |
| **LLM Gateway Health** | `http://localhost:8000/health` | Shows active `llm_provider` & `stt_provider` |
| **RabbitMQ Dashboard** | `http://localhost:15672` | User: `cadence_mq` / Pass: `cadence_mq_password` |

---

## 🛠️ Troubleshooting & Commands

- **Stop All Containers**:
  ```bash
  docker-compose down
  ```
- **View Live Container Logs**:
  ```bash
  docker-compose logs -f
  ```
- **Rebuild Single Service (e.g. LLM client)**:
  ```bash
  docker-compose up --build cadence-llm-client
  ```
