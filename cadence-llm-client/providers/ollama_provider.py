import os
import json
import asyncio
import httpx
from providers import EXTRACTION_SCHEMA, get_setting, get_system_prompt, validate_extraction

_cached_ollama_url = None

async def get_resolved_ollama_url(base_url=None) -> str:
    """Intelligently resolves Ollama URL.
    Tries configured OLLAMA_BASE_URL (e.g. http://localhost:11434), and if inside Docker,
    automatically falls back to http://host.docker.internal:11434 so users can write localhost in .env.
    """
    global _cached_ollama_url
    if base_url is None and _cached_ollama_url:
        return _cached_ollama_url

    configured_url = (base_url or os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")).rstrip("/")
    candidates = [configured_url]
    
    if "localhost" in configured_url or "127.0.0.1" in configured_url:
        docker_host_url = configured_url.replace("localhost", "host.docker.internal").replace("127.0.0.1", "host.docker.internal")
        if docker_host_url not in candidates:
            candidates.append(docker_host_url)

    for candidate in candidates:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{candidate}/api/tags")
                if resp.status_code == 200:
                    if base_url is None:
                        _cached_ollama_url = candidate
                    return candidate
        except Exception:
            continue

    if base_url is None:
        _cached_ollama_url = configured_url
    return configured_url

def get_ollama_model(settings=None) -> str:
    return get_setting(settings, "model") or os.getenv("OLLAMA_MODEL") or os.getenv("LLM_MODEL") or os.getenv("DEFAULT_LLM_MODEL") or "ornith:9b"

async def validate_ollama_model():
    """Validates that Ollama server is reachable and the requested model is installed locally. Fails startup if unavailable."""
    model_name = get_ollama_model()
    target_url = await get_resolved_ollama_url()
    print(f"[Startup Validation] Validating Ollama server at '{target_url}' for model '{model_name}'...")
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{target_url}/api/tags")
            if resp.status_code != 200:
                raise RuntimeError(f"Ollama server returned status code {resp.status_code}")
            
            data = resp.json()
            models = [m.get("name") for m in data.get("models", [])]
            
            # Check if model_name matches any installed model tag
            found = any(model_name.lower() in m.lower() for m in models)
            if not found:
                raise RuntimeError(
                    f"Requested model '{model_name}' is not installed in Ollama.\n"
                    f"Installed models: {models}\n"
                    f"Please run 'ollama pull {model_name}' to download it."
                )
            
            print(f"[Startup Validation] Ollama model '{model_name}' verified and ready at {target_url}.")
    except httpx.ConnectError:
        raise RuntimeError(f"Could not connect to Ollama server at '{target_url}'. Ensure Ollama is running.")
    except Exception as e:
        raise RuntimeError(f"Ollama startup validation failed: {str(e)}")

def parse_json_safely(raw_text: str, fallback_prompt_text: str) -> dict:
    """Parses JSON safely from model output, stripping markdown blocks and extracting outer braces."""
    if not raw_text or not raw_text.strip():
        return {"title": fallback_prompt_text[:40], "content": fallback_prompt_text, "priority": "medium", "due_date": None}
    
    clean = raw_text.strip()
    if "```json" in clean:
        clean = clean.split("```json")[1].split("```")[0].strip()
    elif "```" in clean:
        clean = clean.split("```")[1].split("```")[0].strip()

    # Locate outer curly braces
    start_idx = clean.find('{')
    end_idx = clean.rfind('}')
    if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
        clean = clean[start_idx:end_idx + 1]

    try:
        data = json.loads(clean)
        if isinstance(data, dict):
            return data
    except Exception as e:
        print(f"[Ollama Warning] JSON parse error: {e}. Raw response was: '{raw_text}'")

    raise ValueError("Ollama returned invalid JSON extraction output")

async def extract_task(text: str, settings=None) -> dict:
    """Extracts task fields using configured local Ollama model with a 60-second timeout."""
    model_name = get_ollama_model(settings)
    base_url = get_setting(settings, "base_url")
    target_url = await get_resolved_ollama_url(base_url) if base_url else await get_resolved_ollama_url()

    async def _extract():
        async with httpx.AsyncClient(timeout=None) as client:
            resp = await client.post(
                f"{target_url}/api/generate",
                json={
                    "model": model_name,
                    "system": get_system_prompt(),
                    "prompt": text,
                    "format": EXTRACTION_SCHEMA,
                    "stream": False,
                    "options": {"temperature": 0.1, "num_predict": 768},
                },
            )
            if resp.status_code != 200:
                raise RuntimeError(f"Ollama returned HTTP {resp.status_code}: {resp.text}")
            
            data = resp.json()
            # Thinking-capable models may place the final JSON in `thinking`
            # while leaving `response` empty when structured output is used.
            response_text = data.get("response", "") or data.get("thinking", "")
            return validate_extraction(parse_json_safely(response_text, text))

    try:
        return await asyncio.wait_for(_extract(), timeout=60.0)
    except asyncio.TimeoutError:
        raise RuntimeError(f"Ollama local LLM extraction ({model_name}) timed out after 60 seconds")
