# Cadence Telegram Bot Service (`cadence-bot`)

The **cadence-bot** microservice handles all Telegram interactions for Cadence, offering an asynchronous, event-driven interface for voice notes, guided task forms, interactive inline button controls, and real-time cross-platform notifications.

---

## 🏗️ Component Architecture

```
┌────────────────────────┐          ┌───────────────────────┐          ┌───────────────────────┐
│     Telegram User      │◄─Polling─►│   cadence-bot Service │◄─RabbitMQ┤    cadence-backend    │
│  (Voice & Text Commands)│          │  (python-telegram-bot)│          │ (bot-inbound/outbound)│
└────────────────────────┘          └───────────────────────┘          └───────────────────────┘
```

---

## 🚀 Key Features

- **🎙️ Direct Voice Memo Processing**: Instantly accepts voice messages, downloads file buffers asynchronously with custom HTTPX timeouts, and publishes payload to `bot-inbound` for Whisper STT processing.
- **📝 Guided Task Form Conversation**: `/new` wizard leading users through Title, Details, Due Date, and Priority selection.
- **📋 Inline Keyboard Controls**: `/list` view supporting inline completion, field editing (Title, Content, Due Date, Priority), and pagination.
- **HTML Message Formatting**: HTML message formatting with `html.escape()` sanitization preventing entity parsing crashes.
- **Configurable Metadata**: Reads app URLs, tools list, and repository metadata dynamically from `config/app_info.json`.

---

## 💡 Bot Commands

- `/start` — Register user account and show Web Login Username / Chat ID
- `/new` — Launch task creation wizard (Voice Memo or Guided Form)
- `/list` — Paginated task list with inline completion & edit buttons
- `/about` — System overview, architecture highlights, and Web/Landing page links
- `/info` — MCP tool list, microservices directory, and GitHub repository links
- `/help` — Display command guide and quick usage tips

---

## 🛠️ Environment Variables

| Variable | Default Value | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | *Required* | Bot Token obtained from [@BotFather](https://t.me/botfather) |
| `RABBITMQ_URL` | `amqp://guest:guest@localhost:5672` | RabbitMQ connection URL |

---

## 🔧 Local Development & Execution

```bash
# Install dependencies
pip install -r requirements.txt

# Run syntax check
python3 -m py_compile bot.py

# Start bot service
python3 bot.py
```

---

## 🐛 Issues & Contributions

Found a bug or issue specific to the Telegram bot? Submit an issue at:  
👉 **[cadence-bot Issues Tracker](https://github.com/your-org/cadence-bot/issues)**

---

## 📄 License
This microservice is open-source software licensed under the [MIT License](LICENSE).
