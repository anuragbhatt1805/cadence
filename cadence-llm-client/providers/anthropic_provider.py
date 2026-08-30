import os
import json
import asyncio
from anthropic import AsyncAnthropic
from providers import get_setting, get_system_prompt

def get_anthropic_client(settings=None) -> AsyncAnthropic:
    api_key = get_setting(settings, "api_key", os.getenv("ANTHROPIC_API_KEY", ""))
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set in environment variables.")
    base_url = get_setting(settings, "base_url", os.getenv("ANTHROPIC_BASE_URL"))
    kwargs = {"api_key": api_key}
    if base_url:
        kwargs["base_url"] = base_url
    return AsyncAnthropic(**kwargs)

def get_anthropic_model(settings=None) -> str:
    return get_setting(settings, "model") or os.getenv("ANTHROPIC_MODEL") or os.getenv("LLM_MODEL") or "claude-3-5-sonnet-20240620"

async def validate_anthropic_model():
    """Validates that Anthropic API key is set and model connection works at startup."""
    api_key = os.getenv("ANTHROPIC_API_KEY", "")
    if not api_key or api_key == "mock_key":
        raise RuntimeError("ANTHROPIC_API_KEY environment variable is missing or invalid.")
    
    model_name = get_anthropic_model()
    print(f"[Startup Validation] Validating Anthropic connection & model '{model_name}'...")
    try:
        client = get_anthropic_client()
        # Test request with max_tokens=1
        await client.messages.create(
            model=model_name,
            max_tokens=1,
            messages=[{"role": "user", "content": "ping"}],
        )
        print(f"[Startup Validation] Anthropic model '{model_name}' verified successfully.")
    except Exception as e:
        raise RuntimeError(f"Anthropic model '{model_name}' validation failed: {str(e)}")

async def extract_task(text: str, settings=None) -> dict:
    """Extracts task fields using configured Anthropic model with a 60-second timeout."""
    model_name = get_anthropic_model(settings)
    async def _extract():
        client = get_anthropic_client(settings)
        response = await client.messages.create(
            model=model_name,
            max_tokens=1000,
            system=get_system_prompt(),
            messages=[{"role": "user", "content": text}],
            temperature=0.2,
        )
        content = response.content[0].text
        # Parse JSON block
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()
        return json.loads(content)

    try:
        return await asyncio.wait_for(_extract(), timeout=60.0)
    except asyncio.TimeoutError:
        raise RuntimeError(f"Anthropic LLM extraction ({model_name}) timed out after 60 seconds")
