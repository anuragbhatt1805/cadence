# `cadence-bot`

Telegram interface for Cadence. The bot has no database access and communicates with the backend through durable RabbitMQ queues.

## Architecture

```mermaid
flowchart LR
  U[Telegram user] <-->|polling / replies| BOT[python-telegram-bot]
  BOT -->|bot-inbound| MQ[RabbitMQ]
  MQ --> BE[cadence-backend]
  BE -->|bot-outbound| MQ
  BOT -->|voice bytes, text, forms| MQ
```

## Behavior

- `/start` registers the Telegram identity.
- Direct voice and text messages use the multi-intent approval pipeline.
- `/new` provides a structured task form; `/list` provides paging and task controls.
- Pending bundles support confirm, discard, answer, and edit callbacks.
- Message content is HTML-escaped before Telegram rendering.

## Configuration and Development

Set `TELEGRAM_BOT_TOKEN` and `RABBITMQ_URL`.

```bash
pip install -r requirements.txt
python3 -m py_compile bot.py
python3 bot.py
```
