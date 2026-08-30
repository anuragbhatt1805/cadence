import os
import json
import asyncio
from openai import AsyncOpenAI
from providers import get_setting, get_system_prompt

def get_openai_client(settings=None) -> AsyncOpenAI:
    api_key = get_setting(settings, "api_key", os.getenv("OPENAI_API_KEY", ""))
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set in environment variables.")
    base_url = get_setting(settings, "base_url", os.getenv("OPENAI_BASE_URL"))
    kwargs = {"api_key": api_key}
    if base_url:
        kwargs["base_url"] = base_url
    return AsyncOpenAI(**kwargs)

def get_openai_model(settings=None) -> str:
    return get_setting(settings, "model") or os.getenv("OPENAI_MODEL") or os.getenv("LLM_MODEL") or "gpt-4o-mini"

async def validate_openai_model():
    """Validates that OpenAI API key is set and the requested model is accessible at startup."""
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key or api_key == "mock_key":
        raise RuntimeError("OPENAI_API_KEY environment variable is missing or invalid.")
    
    model_name = get_openai_model()
    print(f"[Startup Validation] Validating OpenAI connection & model '{model_name}'...")
    try:
        client = get_openai_client()
        await client.models.retrieve(model_name)
        print(f"[Startup Validation] OpenAI model '{model_name}' verified successfully.")
    except Exception as e:
        raise RuntimeError(f"OpenAI model '{model_name}' validation failed: {str(e)}")

async def transcribe_audio(audio_path: str) -> str:
    """Transcribes audio file using OpenAI Whisper STT API with a 60-second timeout."""
    async def _transcribe():
        client = get_openai_client()
        with open(audio_path, "rb") as audio_file:
            transcript = await client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
            )
            return transcript.text

    try:
        return await asyncio.wait_for(_transcribe(), timeout=60.0)
    except asyncio.TimeoutError:
        raise RuntimeError("OpenAI Whisper STT call timed out after 60 seconds")

async def extract_task(text: str, settings=None) -> dict:
    """Extracts task fields using configured OpenAI model with a 60-second timeout."""
    model_name = get_openai_model(settings)
    async def _extract():
        client = get_openai_client(settings)
        response = await client.chat.completions.create(
            model=model_name,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": get_system_prompt()},
                {"role": "user", "content": text},
            ],
            temperature=0.2,
        )
        content = response.choices[0].message.content
        return json.loads(content)

    try:
        return await asyncio.wait_for(_extract(), timeout=60.0)
    except asyncio.TimeoutError:
        raise RuntimeError(f"OpenAI LLM extraction ({model_name}) timed out after 60 seconds")
