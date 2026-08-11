import os
import httpx
from typing import Any, Dict

backend_url = os.getenv("BACKEND_URL", "http://localhost:3001")
mcp_token = os.getenv("MCP_BEARER_TOKEN", "mcp_secret_token_123")

async def call_mcp_tool(tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """Invokes an MCP tool on the cadence-backend server via HTTP JSON API."""
    url = f"{backend_url}/mcp/call"
    headers = {
        "Authorization": f"Bearer {mcp_token}",
        "Content-Type": "application/json",
    }
    payload = {
        "tool": tool_name,
        "arguments": arguments,
    }

    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
        if resp.status_code != 200:
            raise RuntimeError(f"MCP tool call {tool_name} failed: {resp.text}")
        data = resp.json()
        if not data.get("success"):
            raise RuntimeError(f"MCP tool error: {data.get('error')}")
        return data.get("result")
