"""CIT's bearer-authenticated JSON-RPC endpoint."""

import re
from urllib.parse import urlsplit

import httpx


REPORTS = {
    "agents": ("list_agents", {}),
    "leads": ("list_leads", {"limit": 50}),
    "replies": ("list_replies", {"limit": 25}),
    "posts": ("list_posts", {"limit": 25}),
    "analytics": ("agent_analytics", {"days": 30}),
}
LEAD_ID = re.compile(r"[A-Za-z0-9_-]{1,80}")


class LinkedGrowError(Exception):
    """An error that can be shown in the dashboard without leaking credentials."""


def origin(value: str) -> str:
    try:
        url = urlsplit(value)
        local = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if (not url.hostname or url.username is not None or url.path not in ("", "/")
                or url.query or url.fragment or url.port == 0
                or not (url.scheme == "https" or (local and url.scheme == "http"))):
            raise ValueError
        return str(httpx.URL(value)).rstrip("/")
    except (ValueError, httpx.InvalidURL):
        raise LinkedGrowError("Use the origin of your CIT instance. Use HTTPS unless it runs on localhost.") from None


def loopback_origin(base_url: str) -> str | None:
    """Only the bundled loopback deployment can share CIT's origin."""
    parts = urlsplit(base_url)
    if parts.hostname in {"127.0.0.1", "localhost", "::1"}:
        return base_url
    return None


async def _read(base_url: str, api_key: str, tool: str, arguments: dict) -> str:
    request = {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
               "params": {"name": tool, "arguments": arguments}}
    try:
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            response = await client.post(f"{base_url}/api/mcp", json=request, headers={
                "Authorization": f"Bearer {api_key}",
                "Accept": "application/json, text/event-stream",
            })
        if response.status_code in (401, 403):
            raise LinkedGrowError("The LinkedIn service refused the API key. Check LINKEDGROW_API_KEY.")
        if response.status_code == 429:
            raise LinkedGrowError("CIT is rate limiting requests. Try again in a minute.")
        response.raise_for_status()
        payload = response.json()
        if payload["jsonrpc"] != "2.0" or payload["id"] != 1:
            raise ValueError
        error = payload.get("error")
        if error:
            if error.get("code") == -32001:
                raise LinkedGrowError("The LinkedIn service refused the API key. Check LINKEDGROW_API_KEY.")
            if error.get("code") == -32002:
                raise LinkedGrowError("CIT is rate limiting requests. Try again in a minute.")
            raise LinkedGrowError("CIT could not complete this request.")
        result = payload["result"]
        if result.get("isError"):
            raise LinkedGrowError("CIT could not read this record or report.")
        content = "\n".join(block["text"] for block in result["content"] if block["type"] == "text")
        if not content:
            raise ValueError
        return content
    except httpx.RequestError:
        raise LinkedGrowError("Could not reach CIT. Check LINKEDGROW_URL and that CIT is running.") from None
    except (httpx.HTTPStatusError, ValueError, KeyError, TypeError, AttributeError):
        raise LinkedGrowError("CIT returned an unexpected response. Check that its API is available.") from None


async def report(base_url: str, api_key: str, view: str) -> str:
    tool, arguments = REPORTS[view]
    return await _read(base_url, api_key, tool, arguments)


async def lead_profile(base_url: str, api_key: str, lead_id: str) -> str:
    if not LEAD_ID.fullmatch(lead_id):
        raise LinkedGrowError("Enter a valid CIT lead ID from the Leads report.")
    detail = await _read(base_url, api_key, "get_lead", {"id": lead_id})
    # get_lead emits these four fixed fields before any free-form profile text.
    # Only the profile URL is imported from the MCP response.
    header = detail.split("\n", 4)
    if len(header) != 5 or header[0] != f"id: {lead_id}" or not header[3].startswith("profile: "):
        raise LinkedGrowError("CIT returned an unexpected lead format.")
    profile = header[3].removeprefix("profile: ")
    try:
        url = urlsplit(profile)
        slug = re.fullmatch(r"/in/([a-zA-Z0-9_%\-]+)/?", url.path)
        if (url.scheme == "https" and url.hostname in {"linkedin.com", "www.linkedin.com"}
                and url.username is None and url.port is None and slug):
            return f"https://www.linkedin.com/in/{slug[1].lower()}"
    except ValueError:
        pass
    raise LinkedGrowError("This lead has no supported LinkedIn profile URL.")
