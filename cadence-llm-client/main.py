import os
import base64
import tempfile
import asyncio
import subprocess
from contextlib import asynccontextmanager
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from typing import Literal, Optional

from providers import openai_provider, anthropic_provider, ollama_provider, whisper_local_provider, validate_extraction

INTERNAL_SECRET = os.getenv("INTERNAL_API_SECRET", "internal_secret_key_123")
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai").lower()
STT_PROVIDER = os.getenv("STT_PROVIDER", "openai").lower()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Startup: Eagerly warm up local Whisper model if STT_PROVIDER is local
    if STT_PROVIDER in ["local", "faster_whisper", "ollama"]:
        print("[Startup] Initializing local Whisper model in background...")
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, whisper_local_provider.warmup_model)

    # 2. Startup: Validate selected LLM Provider & Model connectivity/availability
    # If the provider is unreachable or model is missing, fail application boot!
    import sys
    try:
        if LLM_PROVIDER == "anthropic":
            await anthropic_provider.validate_anthropic_model()
        elif LLM_PROVIDER == "ollama":
            await ollama_provider.validate_ollama_model()
        else:
            await openai_provider.validate_openai_model()
    except Exception as e:
        print(f"❌ [FATAL STARTUP ERROR] LLM Provider '{LLM_PROVIDER}' model validation failed:\n{e}", file=sys.stderr)
        print("❌ Terminating Cadence LLM Client service application boot.", file=sys.stderr)
        sys.exit(1)

    yield

app = FastAPI(title="Cadence LLM Client API", lifespan=lifespan)

class LLMSettings(BaseModel):
    provider: Optional[Literal["ollama", "openai", "anthropic"]] = None
    model: Optional[str] = None
    base_url: Optional[str] = None
    api_key: Optional[str] = None

class ExtractRequest(BaseModel):
    audio_b64: Optional[str] = None
    text: Optional[str] = None
    user_id: str
    correlation_id: Optional[str] = None
    context: Optional[dict] = None
    llm_settings: Optional[LLMSettings] = None

@app.post("/process")
async def process_task(authorization: Optional[str] = Header(None)):
    """The legacy write-capable endpoint has been retired."""
    if not authorization or not authorization.startswith("Bearer ") or authorization.split(" ", 1)[1] != INTERNAL_SECRET:
        raise HTTPException(status_code=401, detail="Unauthorized")
    raise HTTPException(status_code=410, detail="/process has been retired; use /extract")

@app.get("/health")
async def health():
    return {"status": "ok", "llm_provider": LLM_PROVIDER, "stt_provider": STT_PROVIDER}

@app.post("/extract")
async def extract_intents(req: ExtractRequest, authorization: Optional[str] = Header(None)):
    """Return an uncommitted, validated intent proposal for the backend."""
    if not authorization or not authorization.startswith("Bearer ") or authorization.split(" ", 1)[1] != INTERNAL_SECRET:
        raise HTTPException(status_code=401, detail="Unauthorized")

    transcript = req.text
    if req.audio_b64:
        temp_in_path = None
        temp_wav_path = None
        try:
            audio_bytes = base64.b64decode(req.audio_b64)
            with tempfile.NamedTemporaryFile(suffix=".oga", delete=False) as temp_in:
                temp_in.write(audio_bytes)
                temp_in_path = temp_in.name
            temp_wav_path = temp_in_path.replace(".oga", ".wav")
            subprocess.run(["ffmpeg", "-y", "-i", temp_in_path, "-ac", "1", "-ar", "16000", temp_wav_path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
            transcript = await whisper_local_provider.transcribe_audio_local(temp_wav_path) if STT_PROVIDER in ["local", "faster_whisper", "ollama"] else await openai_provider.transcribe_audio(temp_wav_path)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Audio processing error: {str(e)}")
        finally:
            for path in (temp_in_path, temp_wav_path):
                if path and os.path.exists(path): os.remove(path)

    if not transcript:
        raise HTTPException(status_code=400, detail="No audio transcript or text provided")
    settings = req.llm_settings.model_dump(exclude_none=True) if req.llm_settings else None
    try:
        provider = settings.get("provider", LLM_PROVIDER) if settings else LLM_PROVIDER
        if provider == "anthropic":
            extracted = await anthropic_provider.extract_task(transcript, settings) if settings else await anthropic_provider.extract_task(transcript)
        elif provider == "ollama":
            extracted = await ollama_provider.extract_task(transcript, settings) if settings else await ollama_provider.extract_task(transcript)
        else:
            extracted = await openai_provider.extract_task(transcript, settings) if settings else await openai_provider.extract_task(transcript)
        validated = validate_extraction(extracted)
        intents = validated["intents"]
        if not isinstance(intents, list): raise ValueError("intents must be an array")
        return {"success": True, "transcript": transcript, "intents": intents, "questions": extracted.get("questions", [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Intent extraction error: {str(e)}")
