import os
import base64
import tempfile
import asyncio
import subprocess
from contextlib import asynccontextmanager
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from typing import Optional

from providers import openai_provider, anthropic_provider, ollama_provider, whisper_local_provider
from mcp_client import call_mcp_tool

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

class ProcessRequest(BaseModel):
    audio_b64: Optional[str] = None
    text: Optional[str] = None
    user_id: str
    correlation_id: Optional[str] = None

@app.get("/health")
async def health():
    return {"status": "ok", "llm_provider": LLM_PROVIDER, "stt_provider": STT_PROVIDER}

@app.post("/process")
async def process_task(req: ProcessRequest, authorization: Optional[str] = Header(None)):
    # Validate internal bearer token
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    token = authorization.split(" ")[1]
    if token != INTERNAL_SECRET:
        raise HTTPException(status_code=401, detail="Invalid internal token")

    transcript = req.text

    # 1. Handle Voice STT if audio_b64 is provided
    if req.audio_b64:
        temp_in_path = None
        temp_wav_path = None
        try:
            audio_bytes = base64.b64decode(req.audio_b64)
            with tempfile.NamedTemporaryFile(suffix=".oga", delete=False) as temp_in:
                temp_in.write(audio_bytes)
                temp_in_path = temp_in.name

            temp_wav_path = temp_in_path.replace(".oga", ".wav")

            # Convert .oga (Opus) to .wav via ffmpeg
            cmd = ["ffmpeg", "-y", "-i", temp_in_path, "-ac", "1", "-ar", "16000", temp_wav_path]
            subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

            # Perform STT based on STT_PROVIDER (local faster-whisper vs OpenAI cloud)
            if STT_PROVIDER in ["local", "faster_whisper", "ollama"]:
                transcript = await whisper_local_provider.transcribe_audio_local(temp_wav_path)
            else:
                transcript = await openai_provider.transcribe_audio(temp_wav_path)

        except asyncio.TimeoutError:
            raise HTTPException(status_code=504, detail="Whisper STT processing timed out after 60 seconds")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Audio processing error: {str(e)}")
        finally:
            # Clean up temp files in all execution paths
            if temp_in_path and os.path.exists(temp_in_path):
                os.remove(temp_in_path)
            if temp_wav_path and os.path.exists(temp_wav_path):
                os.remove(temp_wav_path)

    if not transcript:
        raise HTTPException(status_code=400, detail="No audio transcript or text provided")

    # 2. Extract structured task using selected LLM provider
    try:
        if LLM_PROVIDER == "anthropic":
            extracted = await anthropic_provider.extract_task(transcript)
        elif LLM_PROVIDER == "ollama":
            extracted = await ollama_provider.extract_task(transcript)
        else:
            extracted = await openai_provider.extract_task(transcript)
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="LLM extraction timed out after 60 seconds")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM extraction error: {str(e)}")

    # 3. Call backend MCP tools to inspect tasks & create task
    try:
        # Step A: list current tasks to evaluate context
        existing_tasks = await call_mcp_tool("list_tasks", {"user_id": req.user_id, "limit": 10})

        # Step B: create task via MCP
        task = await call_mcp_tool("create_task", {
            "title": extracted.get("title", "Untitled Task"),
            "content": extracted.get("content"),
            "due_date": extracted.get("due_date"),
            "priority": extracted.get("priority", "medium"),
            "user_id": req.user_id,
            "source": "voice" if req.audio_b64 else "text",
            "raw_transcript": transcript,
        })

        # Step C: If priority is high, evaluate priority cascade
        if extracted.get("priority") == "high":
            await call_mcp_tool("cascade_priority", {
                "task_id": task["id"],
                "new_priority": "high",
                "user_id": req.user_id,
                "reasoning": f"Urgent task created from voice/text: {transcript}",
            })

        return {"success": True, "task": task, "transcript": transcript}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"MCP task execution error: {str(e)}")
