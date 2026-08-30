# Cadence Speech & LLM Gateway (`cadence-llm-client`)

The **cadence-llm-client** microservice is a FastAPI gateway responsible for Speech-to-Text (STT) transcription and structured LLM task extraction. It supports 100% offline self-hosted AI models as well as cloud AI APIs.

---

## 🏗️ Component Architecture

```
                                  ┌───────────────────────────┐
                                  │      STT Engine           │
                                  │ Faster-Whisper / OpenAI   │
                                  └─────────────▲─────────────┘
                                                │
┌───────────────────────┐         ┌─────────────┴─────────────┐         ┌───────────────────────────┐
│    cadence-backend    │─HTTP───►│   FastAPI LLM Gateway     │─HTTP───►│      LLM Engine           │
│  (Queue Processing)   │  /extract│  (cadence-llm-client)    │         │ Ollama / OpenAI / Claude  │
└───────────────────────┘         └───────────────────────────┘         └───────────────────────────┘
```

---

## 🚀 Key Features

- **🎙️ Speech-to-Text (STT) Providers**:
  - `local`: Open-source `faster-whisper` (CTranslate2 backend) running 100% offline. Pre-downloads model weights (`base`, `small`, etc.) into Docker image layers on build.
  - `openai`: OpenAI Whisper API (`whisper-1`).
- **🧠 LLM Task Extraction Providers**:
  - `ollama`: Local Ollama integration (`llama3`, `llama3.2:1b`, `qwen2.5:3b`, etc.) with automatic `localhost` to `host.docker.internal` resolution and JSON sanitization.
  - `openai`: OpenAI Chat Completions (`gpt-4o-mini`, `gpt-4o`).
  - `anthropic`: Anthropic Claude (`claude-3-5-sonnet-20240620`, `claude-3-haiku-20240307`).
- **🛡️ Fail-Fast Startup Validation**: Automatically validates API keys, model availability, and network reachability during container boot (`sys.exit(1)` on error).
- **🔒 Extraction-only boundary**: `/extract` returns validated intent proposals and never writes to Cadence. The retired `/process` endpoint returns `410 Gone`.

---

## 🛠️ Environment Variables

| Variable | Default Value | Description |
|---|---|---|
| `PORT` | `8000` | FastAPI server port |
| `STT_PROVIDER` | `local` | `local` (faster-whisper) or `openai` |
| `WHISPER_MODEL` | `base` | `tiny`, `base`, `small`, `medium`, `large-v3-turbo` |
| `LLM_PROVIDER` | `openai` | `ollama`, `openai`, `anthropic` |
| `LLM_MODEL` | `""` | Optional universal model override |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model for OpenAI provider |
| `ANTHROPIC_MODEL` | `claude-3-5-sonnet-20240620` | Model for Anthropic provider |
| `OLLAMA_MODEL` | `llama3` | Model for Ollama provider |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama service endpoint |
| `OPENAI_BASE_URL` | SDK default | Optional OpenAI-compatible endpoint |
| `ANTHROPIC_BASE_URL` | SDK default | Optional Anthropic-compatible endpoint |
| `OPENAI_API_KEY` | `""` | OpenAI API key |
| `ANTHROPIC_API_KEY` | `""` | Anthropic API key |
| `INTERNAL_API_SECRET` | `cadence_internal_secret` | Internal authentication secret |

---

## 🔧 Local Development

```bash
# Install dependencies
pip install -r requirements.txt

# Pre-download Whisper model weights
python download_model.py

# Check syntax
python3 -m py_compile main.py providers/*.py

# Run development server
uvicorn main:app --reload --port 8000
```

---

## 🐛 Issues & Contributions

Found a bug or issue specific to the LLM Client microservice? Submit an issue at:  
👉 **[cadence-llm-client Issues Tracker](https://github.com/your-org/cadence-llm-client/issues)**

---

## 📄 License
This microservice is open-source software licensed under the [MIT License](LICENSE).
