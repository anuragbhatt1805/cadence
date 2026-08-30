import os
from typing import Dict, Any


def get_setting(settings: Dict[str, Any] | None, name: str, fallback: Any = None) -> Any:
    """Return a non-null per-request setting, otherwise the configured fallback."""
    if settings and settings.get(name) is not None:
        return settings[name]
    return fallback

# JSON Schema used for Ollama structured-output generation. Kept deliberately
# simple (no cross-field constraints) so smaller local models can satisfy it
# via grammar-constrained decoding.
EXTRACTION_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "properties": {
        "intents": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {
                        "type": "string",
                        "enum": [
                            "create_task",
                            "log_time",
                            "create_timesheet_entry",
                            "complete_task",
                            "update_status",
                            "add_comment",
                        ],
                    },
                    "task_ref": {"type": ["string", "null"]},
                    "title": {"type": ["string", "null"]},
                    "description": {"type": ["string", "null"]},
                    "due_date": {"type": ["string", "null"]},
                    "priority": {"type": ["string", "null"]},
                    "category": {"type": ["string", "null"]},
                    "project": {"type": ["string", "null"]},
                    "tags": {"type": "array", "items": {"type": "string"}},
                    "links": {"type": "array", "items": {"type": "string"}},
                    "date": {"type": ["string", "null"]},
                    "minutes": {"type": ["integer", "null"]},
                    "comment": {"type": ["string", "null"]},
                    "status": {"type": ["string", "null"]},
                },
                "required": ["type"],
            },
        },
        "questions": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["intents", "questions"],
}

SYSTEM_EXTRACTION_PROMPT = """You are Cadence, an assistant that converts ONE English message into structured actions. Today's date is {current_date}.

Output ONLY a JSON object: {{"intents": [...], "questions": [...]}}. Each intent has: type, title, description, due_date, priority, category, project, task_ref, tags, links, date, minutes, comment, status.

Intent types:
- create_task: future work or a reminder.
- log_time: past work WITH a stated duration, on a task the user mentions.
- create_timesheet_entry: past work or a meeting with a duration but NO matching named task.
- complete_task: finishing language ("mark X complete", "done with X").
- update_status: blocked / on hold / in review language.
- add_comment: commentary or notes about a task.

Field rules:
- type is required; set every other field to null when the message does not state it. NEVER invent values.
- Copy dates VERBATIM in YYYY-MM-DD form as written in the message. Resolve "today" to {current_date}. If only a vague phrase like "next week" is given, use null.
- minutes is an integer (90 minutes -> 90, 2 hours -> 120, "half an hour" -> 30). null when no duration is stated.
- priority: only "low", "medium", or "high", and only when explicitly stated; otherwise null.
- For "the <Project> <Category> task: <Title>" phrasing, set project and category from those exact words and title to the task name.
- For "a task called <Title> for the <Project> project", set project and leave category null.
- task_ref: the existing task name the user refers to (for log_time, complete_task, update_status, add_comment). null for create_task.
- One message can yield MULTIPLE intents. Produce one intent per distinct action.
- If a duration is clearly required but missing, still emit the intent with minutes null AND add a short clarifying question to questions.

Examples:

Message: "Create the Atlas Design task: Ship onboarding revamp, due 2026-09-04, priority high."
{{"intents": [{{"type": "create_task", "title": "Ship onboarding revamp", "description": null, "due_date": "2026-09-04", "priority": "high", "category": "Design", "project": "Atlas", "task_ref": null, "tags": [], "links": [], "date": null, "minutes": null, "comment": null, "status": null}}], "questions": []}}

Message: "Please add a low task called Draft Q3 plan for the Nebula project due on 2026-09-10."
{{"intents": [{{"type": "create_task", "title": "Draft Q3 plan", "description": null, "due_date": "2026-09-10", "priority": "low", "category": null, "project": "Nebula", "task_ref": null, "tags": [], "links": [], "date": null, "minutes": null, "comment": null, "status": null}}], "questions": []}}

Message: "Log 90 minutes on quarterly tax filing for Ops in Orion on 2026-09-02."
{{"intents": [{{"type": "log_time", "title": "quarterly tax filing", "description": null, "due_date": null, "priority": null, "category": "Ops", "project": "Orion", "task_ref": "quarterly tax filing", "tags": [], "links": [], "date": "2026-09-02", "minutes": 90, "comment": null, "status": null}}], "questions": []}}

Message: "Mark quarterly tax filing complete."
{{"intents": [{{"type": "complete_task", "title": null, "description": null, "due_date": null, "priority": null, "category": null, "project": null, "task_ref": "quarterly tax filing", "tags": [], "links": [], "date": null, "minutes": null, "comment": null, "status": null}}], "questions": []}}

Message: "Create task Prepare sales demo for Nebula due 2026-09-05, and log 45 minutes on quarterly tax filing today."
{{"intents": [{{"type": "create_task", "title": "Prepare sales demo", "description": null, "due_date": "2026-09-05", "priority": null, "category": null, "project": "Nebula", "task_ref": null, "tags": [], "links": [], "date": null, "minutes": null, "comment": null, "status": null}}, {{"type": "log_time", "title": "quarterly tax filing", "description": null, "due_date": null, "priority": null, "category": null, "project": null, "task_ref": "quarterly tax filing", "tags": [], "links": [], "date": "{current_date}", "minutes": 45, "comment": null, "status": null}}], "questions": []}}

Message: "I need to think about pricing redesign next week."
{{"intents": [{{"type": "create_task", "title": "pricing redesign", "description": null, "due_date": null, "priority": null, "category": null, "project": null, "task_ref": null, "tags": [], "links": [], "date": null, "minutes": null, "comment": null, "status": null}}], "questions": []}}

Message: "Log some time on quarterly tax filing; I forgot the duration."
{{"intents": [{{"type": "log_time", "title": "quarterly tax filing", "description": null, "due_date": null, "priority": null, "category": null, "project": null, "task_ref": "quarterly tax filing", "tags": [], "links": [], "date": null, "minutes": null, "comment": null, "status": null}}], "questions": ["How long did you work on quarterly tax filing?"]}}
"""


def get_system_prompt() -> str:
    import datetime
    current_date = datetime.datetime.now().strftime("%Y-%m-%d")
    return SYSTEM_EXTRACTION_PROMPT.format(current_date=current_date)


def validate_extraction(payload: Any) -> Dict[str, Any]:
    """Strict validation of model output. Raises ValueError on any violation.

    This replaces the old silent fallback: invalid output must never be
    laundered into a fake intent.
    """
    if not isinstance(payload, dict):
        raise ValueError("output must be a JSON object")
    intents = payload.get("intents")
    if not isinstance(intents, list):
        raise ValueError("intents must be an array")
    questions = payload.get("questions", [])
    if not isinstance(questions, list) or not all(isinstance(q, str) for q in questions):
        raise ValueError("questions must be an array of strings")

    allowed_types = {
        "create_task",
        "log_time",
        "create_timesheet_entry",
        "complete_task",
        "update_status",
        "add_comment",
    }
    cleaned = []
    for index, intent in enumerate(intents):
        if not isinstance(intent, dict):
            raise ValueError(f"intents[{index}] must be an object")
        intent_type = intent.get("type")
        if intent_type not in allowed_types:
            raise ValueError(f"intents[{index}].type '{intent_type}' is not a known intent type")
        priority = intent.get("priority")
        if priority is not None and priority not in ("low", "medium", "high"):
            priority = None
        minutes = intent.get("minutes")
        if minutes is not None:
            try:
                minutes = int(minutes)
                if minutes <= 0:
                    minutes = None
            except (TypeError, ValueError):
                minutes = None
        cleaned.append({**intent, "priority": priority, "minutes": minutes})
    return {"intents": cleaned, "questions": questions}
