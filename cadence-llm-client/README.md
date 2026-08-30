# `cadence-llm-client`

Stateless FastAPI gateway for audio transcription and strict multi-intent extraction. It never creates, updates, or deletes Cadence records.

## Architecture

```mermaid
flowchart LR
  BE[cadence-backend] -->|Bearer /extract + user settings| API[FastAPI gateway]
  API -->|local audio| W[Whisper]
  API --> O[Ollama]
  API --> OA[OpenAI]
  API --> A[Anthropic]
  API --> JSON[Validated intent JSON]
  JSON --> BE
```

Provider, model, base URL, and API key can be supplied per request from encrypted user settings; environment defaults remain the fallback. Whisper remains instance-wide. `/process` is retired with HTTP 410.

## Configuration

Set `INTERNAL_API_SECRET`, `STT_PROVIDER`, `WHISPER_MODEL`, and default LLM provider variables such as `LLM_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`.

## Development

```bash
pip install -r requirements.txt
python3 -m py_compile main.py providers/*.py
uvicorn main:app --host 0.0.0.0 --port 8000
```
