import os
import json
import base64
import logging
import threading
import asyncio
import uuid
import html
import pika
from typing import Dict, Any

from telegram import (
    Update,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
)
from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    CallbackQueryHandler,
    ConversationHandler,
    ContextTypes,
    filters,
)
from telegram.request import HTTPXRequest

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)
# HTTP client URLs include the bot token; never emit them at INFO level.
for noisy_logger in ("httpx", "httpcore", "telegram", "telegram.ext"):
    logging.getLogger(noisy_logger).setLevel(logging.WARNING)

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://guest:guest@localhost:5672")

# States for /new conversation
CHOOSING_MODE, INPUT_TITLE, INPUT_CONTENT, INPUT_DUE_DATE, INPUT_PRIORITY, INPUT_EDIT_VALUE = range(6)

# Global dictionary to map correlation_id or chat_id -> pending edit message info
pending_messages: Dict[str, Dict[str, Any]] = {}
user_edit_state: Dict[int, Dict[str, Any]] = {}
pending_intent_state: Dict[int, Dict[str, Any]] = {}

# RabbitMQ Publisher helper
def publish_inbound(payload: dict):
    try:
        params = pika.URLParameters(RABBITMQ_URL)
        connection = pika.BlockingConnection(params)
        channel = connection.channel()
        channel.queue_declare(queue="bot-inbound", durable=True)
        channel.basic_publish(
            exchange="",
            routing_key="bot-inbound",
            body=json.dumps(payload),
            properties=pika.BasicProperties(delivery_mode=2),
        )
        connection.close()
    except Exception as e:
        logger.error(f"Error publishing to bot-inbound: {e}")

# Helper to load app_info.json metadata
def load_app_info() -> dict:
    config_path = os.path.join(os.path.dirname(__file__), "config", "app_info.json")
    if os.path.exists(config_path):
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading app_info.json: {e}")
    return {
        "app_name": "Cadence",
        "version": "1.0.0",
        "tagline": "Voice-First Event-Driven Intelligent Task Management System",
        "description": "Cadence is an event-driven, microservices-based task orchestration system.",
        "website_url": "http://localhost:3000",
        "landing_url": "http://localhost:3002",
        "docs_url": "http://localhost:3002/docs",
        "tools": ["create_task", "update_task", "list_tasks", "complete_task", "delete_task", "cascade_priority"],
        "github_urls": {"root": "https://github.com/your-org/cadence"},
        "issues_urls": {"root": "https://github.com/your-org/cadence/issues"}
    }

# Command: /about
async def about_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    info = load_app_info()
    text = (
        f"⚡ <b>{html.escape(info.get('app_name', 'Cadence'))} v{info.get('version', '1.0.0')}</b>\n"
        f"<i>{html.escape(info.get('tagline', ''))}</i>\n\n"
        f"{html.escape(info.get('description', ''))}\n\n"
        f"✨ <b>Key System Features:</b>\n"
        f"• 🎙️ Dual Task Creation (Voice Memo & Guided Form)\n"
        f"• ⚡ 100% Offline AI Stack (Faster-Whisper + Ollama)\n"
        f"• 🔺 Dynamic Priority Cascading & Rebalancing\n"
        f"• ⏰ Smart Milestone Reminders (-24h, -12h, -4h, -1h, overdue)\n"
        f"• 📊 Real-Time Web SPA Synchronized via Server-Sent Events (SSE)"
    )
    keyboard = [
        [
            InlineKeyboardButton("🌐 Web Portal", url=info.get("website_url", "http://localhost:3000")),
            InlineKeyboardButton("🚀 Landing Page", url=info.get("landing_url", "http://localhost:3002")),
        ],
        [
            InlineKeyboardButton("📖 Documentation", url=info.get("docs_url", "http://localhost:3002/docs")),
            InlineKeyboardButton("🐙 GitHub Repository", url=info.get("github_urls", {}).get("root", "https://github.com/your-org/cadence")),
        ]
    ]
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=InlineKeyboardMarkup(keyboard))

# Command: /info
async def info_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    info = load_app_info()
    tools_list = "\n".join([f"• <code>{html.escape(t)}</code>" for t in info.get("tools", [])])
    text = (
        f"🛠️ <b>Cadence Tooling & System Information</b>\n\n"
        f"<b>Model Context Protocol (MCP) Tools:</b>\n{tools_list}\n\n"
        f"<b>System Components:</b>\n"
        f"• <code>cadence-backend</code> (Node.js REST API & Queue Orchestrator)\n"
        f"• <code>cadence-bot</code> (Python Telegram Async Service)\n"
        f"• <code>cadence-frontend</code> (React Glassmorphism Web SPA)\n"
        f"• <code>cadence-llm-client</code> (FastAPI STT/LLM Gateway)\n"
        f"• <code>cadence-infra</code> (Docker Compose Stack)\n"
        f"• <code>cadence-landing</code> (SEO Product Landing & Docs SPA)"
    )
    gh = info.get("github_urls", {})
    issues = info.get("issues_urls", {})
    keyboard = [
        [
            InlineKeyboardButton("📦 Backend Repo", url=gh.get("backend", "#")),
            InlineKeyboardButton("🐛 Backend Issues", url=issues.get("backend", "#")),
        ],
        [
            InlineKeyboardButton("💻 Frontend Repo", url=gh.get("frontend", "#")),
            InlineKeyboardButton("🐛 Frontend Issues", url=issues.get("frontend", "#")),
        ],
        [
            InlineKeyboardButton("🤖 Bot Repo", url=gh.get("bot", "#")),
            InlineKeyboardButton("🐛 Bot Issues", url=issues.get("bot", "#")),
        ],
        [
            InlineKeyboardButton("🧠 LLM Client Repo", url=gh.get("llm_client", "#")),
            InlineKeyboardButton("🐛 LLM Client Issues", url=issues.get("llm_client", "#")),
        ],
        [
            InlineKeyboardButton("🚀 Landing Repo", url=gh.get("landing", "#")),
            InlineKeyboardButton("🐛 Landing Issues", url=issues.get("landing", "#")),
        ],
    ]
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=InlineKeyboardMarkup(keyboard))

# Command: /help
async def help_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    text = (
        "💡 <b>Cadence Command Guide</b>\n\n"
        "• /start - Register your user account and show your web login username\n"
        "• /new - Interactive menu to create a new task (Voice or Guided Form)\n"
        "• /list - View your pending tasks with inline completion & edit buttons\n"
        "• /about - Overview of Cadence, Web Portal links & Architecture\n"
        "• /info - List of Model Context Protocol (MCP) tools & GitHub sub-projects\n"
        "• /help - Display this command guide\n\n"
        "🎙️ <b>Quick Tip:</b> You can also send a <b>direct voice memo</b> into this chat anytime to create a task instantly!"
    )
    await update.message.reply_text(text, parse_mode="HTML")

# Command: /start
async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    user = update.effective_user
    chat_id = update.effective_chat.id

    correlation_id = str(uuid.uuid4())
    publish_inbound({
        "type": "register",
        "telegram_chat_id": chat_id,
        "telegram_username": user.username or f"tg_{chat_id}",
        "first_name": user.first_name,
        "correlation_id": correlation_id,
    })

    await update.message.reply_text("👋 Hello! Setting up your Cadence account...")

# Command: /new
async def new_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [
        [InlineKeyboardButton("🎤 Voice Memo", callback_data="mode:voice")],
        [InlineKeyboardButton("📝 Guided Form", callback_data="mode:manual")],
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    await update.message.reply_text("How would you like to create your new task?", reply_markup=reply_markup)
    return CHOOSING_MODE

async def mode_chosen_callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()

    # Determine button choice
    data = query.data
    if data == "mode:voice":
        await query.edit_message_text("🎙️ Please record and send your voice note now!")
        return CHOOSING_MODE
    elif data == "mode:manual":
        await query.edit_message_text("📝 Step 1/4: Enter the task <b>Title</b>:", parse_mode="HTML")
        return INPUT_TITLE

    return CHOOSING_MODE

# Voice Note Handler inside /new conversation or direct voice message
async def handle_voice_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    voice = update.message.voice
    chat_id = update.effective_chat.id
    correlation_id = str(uuid.uuid4())

    # Send immediate placeholder message
    placeholder = await update.message.reply_text("⏳ Processing your voice memo...")
    
    # Store correlation mapping for in-place edit
    pending_messages[correlation_id] = {
        "chat_id": chat_id,
        "message_id": placeholder.message_id,
    }

    try:
        # Download voice file with timeout safety
        file = await context.bot.get_file(voice.file_id)
        file_bytes = await file.download_as_bytearray()
        audio_b64 = base64.b64encode(file_bytes).decode("utf-8")

        publish_inbound({
            "type": "process_input",
            "chat_id": chat_id,
            "message_id": placeholder.message_id,
            "audio_b64": audio_b64,
            "correlation_id": correlation_id,
        })
    except Exception as e:
        logger.error(f"Error downloading voice note: {e}")
        await context.bot.edit_message_text(
            chat_id=chat_id,
            message_id=placeholder.message_id,
            text=f"❌ <b>Voice Download Failed</b>\n<i>{html.escape(str(e))}</i>",
            parse_mode="HTML"
        )

    return ConversationHandler.END

# Text prompt inside /new guided form
async def input_title_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    context.user_data["title"] = update.message.text
    await update.message.reply_text("📝 Step 2/4: Enter <b>Content/Details</b> (or type /skip to leave blank):", parse_mode="HTML")
    return INPUT_CONTENT

async def input_content_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    text = update.message.text
    context.user_data["content"] = "" if text == "/skip" else text
    await update.message.reply_text("📅 Step 3/4: Enter <b>Due Date</b> (e.g. 'tomorrow 5pm', '2026-08-10', or /skip):", parse_mode="HTML")
    return INPUT_DUE_DATE

async def input_due_date_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    text = update.message.text
    context.user_data["due_date"] = None if text == "/skip" else text

    keyboard = [
        [InlineKeyboardButton("High", callback_data="priority:high"), InlineKeyboardButton("Medium", callback_data="priority:medium")],
        [InlineKeyboardButton("Low", callback_data="priority:low")],
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    await update.message.reply_text("🔺 Step 4/4: Select <b>Priority</b>:", reply_markup=reply_markup, parse_mode="HTML")
    return INPUT_PRIORITY

async def input_priority_callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    priority = query.data.split(":")[1]

    chat_id = update.effective_chat.id
    correlation_id = str(uuid.uuid4())

    placeholder = await query.edit_message_text("⏳ Creating task...")

    pending_messages[correlation_id] = {
        "chat_id": chat_id,
        "message_id": placeholder.message_id,
    }

    publish_inbound({
        "type": "task_manual",
        "chat_id": chat_id,
        "message_id": placeholder.message_id,
        "title": context.user_data.get("title"),
        "content": context.user_data.get("content"),
        "due_date": context.user_data.get("due_date"),
        "priority": priority,
        "correlation_id": correlation_id,
    })

    return ConversationHandler.END

# Command: /list
async def list_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    chat_id = update.effective_chat.id
    correlation_id = str(uuid.uuid4())

    placeholder = await update.message.reply_text("⏳ Fetching your tasks...")
    pending_messages[correlation_id] = {
        "chat_id": chat_id,
        "message_id": placeholder.message_id,
    }

    publish_inbound({
        "type": "list_tasks",
        "chat_id": chat_id,
        "message_id": placeholder.message_id,
        "correlation_id": correlation_id,
        "page": 0,
    })

# Callback Handler for Inline Keyboard (Pagination, Detail, Complete, Edit)
async def callback_query_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    data = query.data
    chat_id = update.effective_chat.id

    if data.startswith("mode:"):
        if data == "mode:voice":
            await query.edit_message_text("🎙️ Please record and send your voice note now!")
        elif data == "mode:manual":
            await query.edit_message_text("📝 Step 1/4: Enter the task <b>Title</b>:", parse_mode="HTML")
        return

    if data.startswith("page:"):
        page = int(data.split(":")[1])
        publish_inbound({
            "type": "list_tasks",
            "chat_id": chat_id,
            "message_id": query.message.message_id,
            "correlation_id": str(uuid.uuid4()),
            "page": page,
        })
        return

    if data.startswith("detail:"):
        task_id = data.split(":")[1]
        publish_inbound({
            "type": "list_tasks",
            "chat_id": chat_id,
            "message_id": query.message.message_id,
            "correlation_id": str(uuid.uuid4()),
            "task_id": task_id,
        })
        return

    if data.startswith("complete:"):
        task_id = data.split(":")[1]
        publish_inbound({
            "type": "complete_task",
            "chat_id": chat_id,
            "message_id": query.message.message_id,
            "task_id": task_id,
            "correlation_id": str(uuid.uuid4()),
        })
        return

    if data.startswith("pending_confirm:") or data.startswith("pending_discard:"):
        action, pending_id = data.split(":", 1)
        publish_inbound({
            "type": "intent_action",
            "chat_id": chat_id,
            "message_id": query.message.message_id,
            "pending_id": pending_id,
            "action": "confirm" if action == "pending_confirm" else "discard",
            "correlation_id": str(uuid.uuid4()),
        })
        await query.edit_message_text("⏳ Applying your choice...")
        return

    if data.startswith("pending_answer:"):
        _, pending_id, question_index = data.split(":")
        pending_intent_state[chat_id] = {"pending_id": pending_id, "question_index": int(question_index), "message_id": query.message.message_id}
        await query.edit_message_text("Reply with the answer, or send /cancel to leave this bundle unchanged.")
        return

    if data.startswith("pending_edit:"):
        _, pending_id, intent_index = data.split(":")
        pending_intent_state[chat_id] = {"pending_id": pending_id, "intent_index": int(intent_index), "message_id": query.message.message_id}
        await query.edit_message_text("Reply with the replacement title, optionally followed by `| minutes`, or send /cancel.", parse_mode="Markdown")
        return

    if data.startswith("edit_menu:"):
        task_id = data.split(":")[1]
        user_edit_state[chat_id] = {"task_id": task_id}
        keyboard = [
            [InlineKeyboardButton("📝 Title", callback_data=f"edit_field:{task_id}:title"), InlineKeyboardButton("📋 Content", callback_data=f"edit_field:{task_id}:content")],
            [InlineKeyboardButton("📅 Due Date", callback_data=f"edit_field:{task_id}:due_date"), InlineKeyboardButton("🔺 Priority", callback_data=f"edit_field:{task_id}:priority")],
            [InlineKeyboardButton("⬅️ Back to Task", callback_data=f"detail:{task_id}")],
        ]
        await query.edit_message_text("Select a field to edit:", reply_markup=InlineKeyboardMarkup(keyboard))
        return

    if data.startswith("edit_field:"):
        _, task_id, field = data.split(":")
        user_edit_state[chat_id] = {"task_id": task_id, "field": field, "message_id": query.message.message_id}
        
        if field == "priority":
            keyboard = [
                [InlineKeyboardButton("High", callback_data=f"set_priority:{task_id}:high"), InlineKeyboardButton("Medium", callback_data=f"set_priority:{task_id}:medium")],
                [InlineKeyboardButton("Low", callback_data=f"set_priority:{task_id}:low")],
            ]
            await query.edit_message_text("Select new priority:", reply_markup=InlineKeyboardMarkup(keyboard))
        else:
            await query.edit_message_text(f"Please reply with the new value for <b>{html.escape(field)}</b>:", parse_mode="HTML")
        return

    if data.startswith("set_priority:"):
        _, task_id, priority = data.split(":")
        publish_inbound({
            "type": "update_task",
            "chat_id": chat_id,
            "message_id": query.message.message_id,
            "task_id": task_id,
            "field": "priority",
            "value": priority,
            "correlation_id": str(uuid.uuid4()),
        })
        return

# Text editing reply handler
async def handle_edit_reply_text(update: Update, context: ContextTypes.DEFAULT_TYPE):
    chat_id = update.effective_chat.id
    if chat_id in pending_intent_state:
        pending_info = pending_intent_state.pop(chat_id)
        text = update.message.text.strip()
        if text.lower() == "/cancel":
            await update.message.reply_text("Pending bundle unchanged.")
            return
        if "question_index" in pending_info:
            publish_inbound({"type": "intent_action", "chat_id": chat_id, "message_id": pending_info.get("message_id"), "pending_id": pending_info["pending_id"], "action": "answer", "question_index": pending_info["question_index"], "answer": text, "correlation_id": str(uuid.uuid4())})
        else:
            parts = [part.strip() for part in text.split("|", 1)]
            updates = {"title": parts[0], "task_ref": parts[0]}
            if len(parts) == 2 and parts[1]:
                try: updates["minutes"] = int(parts[1])
                except ValueError: await update.message.reply_text("Minutes must be a whole number."); return
            publish_inbound({"type": "intent_action", "chat_id": chat_id, "message_id": pending_info.get("message_id"), "pending_id": pending_info["pending_id"], "action": "edit", "intent_index": pending_info["intent_index"], "updates": updates, "correlation_id": str(uuid.uuid4())})
        await update.message.reply_text("⏳ Updating pending bundle...")
        return
    if chat_id in user_edit_state and "field" in user_edit_state[chat_id]:
        edit_info = user_edit_state[chat_id]
        new_val = update.message.text

        publish_inbound({
            "type": "update_task",
            "chat_id": chat_id,
            "message_id": edit_info.get("message_id"),
            "task_id": edit_info["task_id"],
            "field": edit_info["field"],
            "value": new_val,
            "correlation_id": str(uuid.uuid4()),
        })
        del user_edit_state[chat_id]
        await update.message.reply_text("⏳ Updating task...")
        return

    correlation_id = str(uuid.uuid4())
    placeholder = await update.message.reply_text("⏳ Understanding your message...")
    pending_messages[correlation_id] = {"chat_id": chat_id, "message_id": placeholder.message_id}
    publish_inbound({
        "type": "process_input",
        "chat_id": chat_id,
        "message_id": placeholder.message_id,
        "text": update.message.text,
        "correlation_id": correlation_id,
    })

async def cancel_pending_reply(update: Update, context: ContextTypes.DEFAULT_TYPE):
    pending_intent_state.pop(update.effective_chat.id, None)
    await update.message.reply_text("Pending bundle unchanged.")

# Outbound Queue Listener Thread (Consumes bot-outbound from backend)
def run_outbound_listener(app_instance: Application):
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

    def callback(ch, method, properties, body):
        try:
            data = json.loads(body.decode("utf-8"))
            loop.run_until_complete(process_outbound_message(app_instance, data))
            ch.basic_ack(delivery_tag=method.delivery_tag)
        except Exception as e:
            logger.error(f"Error processing bot-outbound message: {e}")
            ch.basic_ack(delivery_tag=method.delivery_tag)

    while True:
        try:
            params = pika.URLParameters(RABBITMQ_URL)
            connection = pika.BlockingConnection(params)
            channel = connection.channel()
            channel.queue_declare(queue="bot-outbound", durable=True)
            channel.basic_consume(queue="bot-outbound", on_message_callback=callback)
            logger.info("Listening on bot-outbound queue...")
            channel.start_consuming()
        except Exception as e:
            logger.error(f"RabbitMQ bot-outbound consumer connection lost: {e}")
            import time
            time.sleep(5)

async def process_outbound_message(app: Application, data: dict):
    msg_type = data.get("type")
    chat_id = data.get("chat_id")
    message_id = data.get("message_id")
    correlation_id = data.get("correlation_id")

    if correlation_id and correlation_id in pending_messages:
        info = pending_messages.pop(correlation_id)
        chat_id = info.get("chat_id", chat_id)
        message_id = info.get("message_id", message_id)

    if not chat_id:
        return

    # Handle error messages
    if msg_type == "error":
        err_msg = html.escape(str(data.get("error", "An unexpected error occurred.")))
        step = html.escape(str(data.get("failure_step", "Processing")))
        text = f"❌ <b>{step} Failed</b>\n<i>{err_msg}</i>"
        if message_id:
            try:
                await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML")
            except Exception:
                await app.bot.send_message(chat_id=chat_id, text=text, parse_mode="HTML")
        else:
            await app.bot.send_message(chat_id=chat_id, text=text, parse_mode="HTML")
        return

    if msg_type == "confirmation_request":
        lines = ["🧾 <b>Please confirm Cadence understood:</b>"]
        for index, intent in enumerate(data.get("intents", []), 1):
            intent_type = html.escape(str(intent.get("type", "action")).replace("_", " "))
            title = html.escape(str(intent.get("title") or intent.get("task_ref") or intent.get("description") or "item"))
            lines.append(f"{index}. <b>{intent_type}</b>: {title}")
        for question in data.get("questions", []):
            lines.append(f"❓ {html.escape(str(question))}")
        keyboard = [[InlineKeyboardButton(f"✏️ Edit {index}", callback_data=f"pending_edit:{data.get('pending_id')}:{index}")] for index, _ in enumerate(data.get("intents", []))]
        keyboard.extend([[InlineKeyboardButton(f"💬 Answer {index}", callback_data=f"pending_answer:{data.get('pending_id')}:{index}")] for index, _ in enumerate(data.get("questions", []))])
        keyboard.append([
            InlineKeyboardButton("✅ Confirm", callback_data=f"pending_confirm:{data.get('pending_id')}"),
            InlineKeyboardButton("❌ Discard", callback_data=f"pending_discard:{data.get('pending_id')}"),
        ])
        if message_id:
            await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text="\n".join(lines), parse_mode="HTML", reply_markup=InlineKeyboardMarkup(keyboard))
        else:
            await app.bot.send_message(chat_id=chat_id, text="\n".join(lines), parse_mode="HTML", reply_markup=InlineKeyboardMarkup(keyboard))
        return

    if msg_type in ("intent_applied", "intent_discarded"):
        text = "✅ Changes saved." if msg_type == "intent_applied" else "🗑️ Changes discarded."
        if message_id:
            try:
                await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text=text)
                return
            except Exception:
                pass
        await app.bot.send_message(chat_id=chat_id, text=text)
        return

    # Handle registration response
    if msg_type == "register_response":
        await app.bot.send_message(chat_id=chat_id, text=data.get("text"), parse_mode="HTML")
        return

    # Handle OTP delivery
    if msg_type == "otp":
        await app.bot.send_message(chat_id=chat_id, text=data.get("text"), parse_mode="HTML")
        return

    # Handle due-date reminders
    if msg_type == "due_reminder":
        payload = data.get("payload", {})
        rem_text = html.escape(str(payload.get("text", "Task Reminder!")))
        await app.bot.send_message(chat_id=chat_id, text=rem_text, parse_mode="HTML")
        return

    # Handle Web-initiated task actions (sent via notifyUser from Frontend REST API)
    if msg_type in ["task_created", "task_updated", "task_completed", "task_deleted"]:
        payload = data.get("payload", {})
        if msg_type == "task_deleted":
            text = "🗑️ <b>Task Deleted on Web Dashboard</b>"
        else:
            task = payload.get("task", {})
            title = html.escape(str(task.get("title", "Task")))
            status = (task.get("status") or "pending").upper()
            priority = (task.get("priority") or "medium").upper()
            due = html.escape(str(task.get("due_date") or "No due date"))
            icon = "✅" if status == "DONE" else "📌"
            action_label = "Task Created on Web" if msg_type == "task_created" else ("Task Completed on Web" if status == "DONE" else "Task Updated on Web")
            text = f"{icon} <b>{action_label}</b>\n\n<b>Title:</b> {title}\n<b>Priority:</b> {priority}\n<b>Due:</b> {due}\n<b>Status:</b> {status}"
        
        await app.bot.send_message(chat_id=chat_id, text=text, parse_mode="HTML")
        return

    # Handle Telegram-initiated task creation/updates response
    if msg_type in ["task_created_response", "task_updated_response", "task_completed_response"]:
        task = data.get("task", {})
        title = html.escape(str(task.get("title", "Task")))
        status = (task.get("status") or "pending").upper()
        priority = (task.get("priority") or "medium").upper()
        due = html.escape(str(task.get("due_date") or "No due date"))

        icon = "✅" if status == "DONE" else "📌"
        action_label = "Task Created" if msg_type == "task_created_response" else ("Task Completed" if status == "DONE" else "Task Updated")
        text = f"{icon} <b>{action_label}</b>\n\n<b>Title:</b> {title}\n<b>Priority:</b> {priority}\n<b>Due:</b> {due}\n<b>Status:</b> {status}"

        keyboard = [[InlineKeyboardButton("📋 View Details / Edit", callback_data=f"detail:{task.get('id')}")]]
        reply_markup = InlineKeyboardMarkup(keyboard)

        if message_id:
            try:
                await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML", reply_markup=reply_markup)
                return  # Successfully edited in-place, DO NOT send duplicate!
            except Exception as err:
                logger.warning(f"Could not edit message {message_id}, falling back to send_message: {err}")
        
        await app.bot.send_message(chat_id=chat_id, text=text, parse_mode="HTML", reply_markup=reply_markup)
        return

    # Handle task list / detail response
    if msg_type == "list_tasks_response":
        # Check if this is a single task detail view
        if data.get("task_id"):
            tasks = data.get("tasks", [])
            target = next((t for t in tasks if t["id"] == data["task_id"]), None)
            if target:
                title = html.escape(str(target.get('title', '')))
                content = html.escape(str(target.get('content') or 'None'))
                priority = html.escape(str(target.get('priority', '').upper()))
                due = html.escape(str(target.get('due_date') or 'No due date'))
                status = html.escape(str(target.get('status', '').upper()))
                text = (
                    f"📌 <b>Task Detail</b>\n\n"
                    f"<b>Title:</b> {title}\n"
                    f"<b>Details:</b> {content}\n"
                    f"<b>Priority:</b> {priority}\n"
                    f"<b>Due:</b> {due}\n"
                    f"<b>Status:</b> {status}"
                )
                keyboard = [
                    [
                        InlineKeyboardButton("✅ Mark Complete", callback_data=f"complete:{target['id']}"),
                        InlineKeyboardButton("✏️ Edit", callback_data=f"edit_menu:{target['id']}"),
                    ],
                    [InlineKeyboardButton("⬅️ Back to List", callback_data="page:0")],
                ]
                reply_markup = InlineKeyboardMarkup(keyboard)
                if message_id:
                    try:
                        await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML", reply_markup=reply_markup)
                        return
                    except Exception:
                        pass
                await app.bot.send_message(chat_id=chat_id, text=text, parse_mode="HTML", reply_markup=reply_markup)
                return

        # Paginated Task List view
        tasks = data.get("tasks", [])
        page = data.get("page", 0)
        has_more = data.get("has_more", False)

        if not tasks:
            text = "📭 You have no pending tasks! Send a voice memo or type /new to create one."
            if message_id:
                try:
                    await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text=text)
                    return
                except Exception:
                    pass
            await app.bot.send_message(chat_id=chat_id, text=text)
            return

        text = f"📋 <b>Your Tasks (Page {page + 1})</b>\nTap a task title to view details or complete/edit:"
        buttons = []
        for t in tasks:
            short_title = t["title"][:28] + "..." if len(t["title"]) > 28 else t["title"]
            p_badge = "🔴" if t["priority"] == "high" else ("🟡" if t["priority"] == "medium" else "🟢")
            buttons.append([InlineKeyboardButton(f"{p_badge} {short_title}", callback_data=f"detail:{t['id']}")])

        nav_row = []
        if page > 0:
            nav_row.append(InlineKeyboardButton("⬅️ Prev", callback_data=f"page:{page - 1}"))
        if has_more:
            nav_row.append(InlineKeyboardButton("Next ➡️", callback_data=f"page:{page + 1}"))
        if nav_row:
            buttons.append(nav_row)

        reply_markup = InlineKeyboardMarkup(buttons)
        if message_id:
            try:
                await app.bot.edit_message_text(chat_id=chat_id, message_id=message_id, text=text, parse_mode="HTML", reply_markup=reply_markup)
                return
            except Exception:
                pass
        await app.bot.send_message(chat_id=chat_id, text=text, parse_mode="HTML", reply_markup=reply_markup)

def main():
    if not TELEGRAM_BOT_TOKEN:
        logger.warning("TELEGRAM_BOT_TOKEN environment variable is not set!")

    request = HTTPXRequest(connect_timeout=30.0, read_timeout=60.0)
    app = Application.builder().token(TELEGRAM_BOT_TOKEN or "dummy_token").request(request).build()

    # /new ConversationHandler
    conv_handler = ConversationHandler(
        entry_points=[CommandHandler("new", new_command)],
        states={
            CHOOSING_MODE: [
                CallbackQueryHandler(mode_chosen_callback),
                MessageHandler(filters.VOICE, handle_voice_message),
            ],
            INPUT_TITLE: [MessageHandler(filters.TEXT & ~filters.COMMAND, input_title_handler)],
            INPUT_CONTENT: [MessageHandler(filters.TEXT, input_content_handler)],
            INPUT_DUE_DATE: [MessageHandler(filters.TEXT, input_due_date_handler)],
            INPUT_PRIORITY: [CallbackQueryHandler(input_priority_callback)],
        },
        fallbacks=[CommandHandler("start", start_command)],
    )

    app.add_handler(CommandHandler("start", start_command))
    app.add_handler(CommandHandler("list", list_command))
    app.add_handler(CommandHandler("about", about_command))
    app.add_handler(CommandHandler("info", info_command))
    app.add_handler(CommandHandler("help", help_command))
    app.add_handler(CommandHandler("cancel", cancel_pending_reply))
    app.add_handler(conv_handler)
    app.add_handler(MessageHandler(filters.VOICE, handle_voice_message))
    app.add_handler(CallbackQueryHandler(callback_query_handler))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_edit_reply_text))

    # Start RabbitMQ Outbound Listener Thread
    listener_thread = threading.Thread(target=run_outbound_listener, args=(app,), daemon=True)
    listener_thread.start()

    logger.info("Starting Echo Telegram bot...")
    app.run_polling()

if __name__ == "__main__":
    main()
