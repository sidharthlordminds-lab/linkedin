"""Serve the bundled LinkedIn web routes on the CIT dashboard origin."""

import re
from http.cookiejar import CookieJar, DefaultCookiePolicy

import httpx
from starlette.requests import Request
from starlette.responses import JSONResponse, StreamingResponse, RedirectResponse

from sellbird.dashboard_auth import is_loopback, parse_host


_PAGE_PREFIXES = frozenset({
    "_next", "dashboard", "docs", "forgot-password", "maintenance", "network-notifications",
    "reset-password", "setup", "sign-in", "sign-up", "team", "uploads", "verify-email",
})
_PUBLIC_ASSETS = frozenset({
    "/favicon.ico", "/icon.svg", "/robots.txt", "/sitemap.xml",
    "/manifest.webmanifest", "/cit-sw.js",
    "/cit-icon-192.png", "/cit-icon-512.png", "/cit-icon-maskable.png",
})
_API_PREFIXES = frozenset({
    "ab-tests", "admin", "agents", "ai", "analytics", "auth", "carousels", "content",
    "cron", "dashboard", "docs", "fonts", "google", "health", "ideas", "internal", "keys",
    "linkedin", "mcp", "media", "network-notifications", "posts", "reddit", "replies", "setup",
    "team", "user", "v1",
})
_HOP_HEADERS = frozenset({
    b"connection", b"keep-alive", b"proxy-authenticate", b"proxy-authorization",
    b"te", b"trailer", b"transfer-encoding", b"upgrade",
})
_SESSION_COOKIE = re.compile(r"(?:__Secure-)?authjs\.session-token(?:\.\d+)?")
_POOL_KEY = "sellbird_linkedin_client"


class _Requests:
    def __init__(self):
        self.client: httpx.AsyncClient | None = None

    def get(self) -> httpx.AsyncClient:
        if self.client is None:
            # Connections can be reused across browsers. Cookies cannot.
            jar = CookieJar(policy=DefaultCookiePolicy(allowed_domains=()))
            self.client = httpx.AsyncClient(timeout=httpx.Timeout(120, connect=5), trust_env=False, cookies=jar)
        return self.client

    async def close(self):
        if self.client is not None:
            await self.client.aclose()


def owns_path(path: str) -> bool:
    parts = path.strip("/").split("/")
    if parts[0] == "api":
        # This endpoint belongs to CIT's coding-agent setup.
        return len(parts) >= 2 and parts[1] in _API_PREFIXES and parts[:3] != ["api", "agents", "connect"]
    return parts[0] in _PAGE_PREFIXES or path in _PUBLIC_ASSETS


def _headers(raw: list[tuple[bytes, bytes]], blocked=frozenset()):
    connection = {name.strip().lower() for key, value in raw if key.lower() == b"connection"
                  for name in value.split(b",")}
    return [(key, value) for key, value in raw if key.lower() not in _HOP_HEADERS | connection | blocked]


def _host(request: Request) -> str | None:
    values = request.headers.getlist("host")
    hostname = parse_host(values[0]) if len(values) == 1 else None
    return values[0].lower() if hostname and is_loopback(hostname) else None


async def workspace_admin(base_url: str, request: Request) -> dict | None:
    """Ask the bundled Auth.js application to verify its own session cookie."""
    host = _host(request)
    cookies = {key: value for key, value in request.cookies.items() if _SESSION_COOKIE.fullmatch(key)}
    if not host or not cookies:
        return None
    pooled = request.scope.get("state", {}).get(_POOL_KEY)
    connections = pooled or _Requests()
    client = connections.get()
    try:
        verification = client.build_request("GET", f"{base_url}/api/auth/session", headers={"Host": host}, timeout=5)
        httpx.Cookies(cookies).set_cookie_header(verification)
        answer = await client.send(verification)
        answer.raise_for_status()
        session = answer.json()
        user = session.get("user") if isinstance(session, dict) else None
        if isinstance(user, dict) and isinstance(user.get("id"), str) and user["id"] and (user.get("role") in {"super_admin", "admin"} or user.get("isAdmin") is True or (user.get("role") == "user" and isinstance(user.get("modules"), dict) and user["modules"].get("crm") is True)):
            return user
        return None
    except (httpx.HTTPError, ValueError):
        return None
    finally:
        if not pooled:
            await connections.close()


class LinkedGrowWeb:
    def __init__(self, app, base_url):
        self.app = app
        self.base_url = base_url

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            connections = _Requests()
            scope.setdefault("state", {})[_POOL_KEY] = connections
            try:
                return await self.app(scope, receive, send)
            finally:
                await connections.close()
        if scope["type"] != "http" or not (base := self.base_url()):
            return await self.app(scope, receive, send)

        request = Request(scope, receive)
        host = _host(request)
        if not host:
            return await JSONResponse({"error": "A loopback host is required."}, status_code=400)(scope, receive, send)

        # A single browser hostname keeps Auth.js cookies shared between both UIs.
        # API clients keep their existing loopback address and bearer credentials.
        if (request.method in {"GET", "HEAD"}
                and request.headers.get("sec-fetch-mode") == "navigate"
                and httpx.URL("http://" + host).host != "localhost"):
            canonical = request.url.replace(hostname="localhost")
            return await RedirectResponse(str(canonical), status_code=307)(scope, receive, send)

        if request.url.path == "/" and request.method in {"GET", "HEAD"} and not request.headers.get("authorization"):
            if not await workspace_admin(base, request):
                destination = "/dashboard/workspace" if any(
                    _SESSION_COOKIE.fullmatch(key) for key in request.cookies
                ) else "/sign-in?callbackUrl=%2F"
                return await RedirectResponse(destination, status_code=307)(scope, receive, send)
        if not owns_path(scope.get("path", "")):
            return await self.app(scope, receive, send)

        origins = request.headers.getlist("origin")
        if request.method not in {"GET", "HEAD", "OPTIONS"} and (
            (origins and origins != [f"http://{host}"])
            or request.headers.get("sec-fetch-site") in {"cross-site", "same-site"}
        ):
            return await JSONResponse({"error": "Cross-origin requests are refused."}, status_code=403)(scope, receive, send)

        path = scope.get("raw_path") or request.url.path.encode()
        query = scope.get("query_string", b"")
        target = httpx.URL(base).copy_with(raw_path=path + (b"?" + query if query else b""))
        blocked = {b"host", b"authorization", b"forwarded", b"x-forwarded-host", b"x-forwarded-proto", b"x-forwarded-for"}
        headers = _headers(list(request.headers.raw), blocked) + [(b"host", host.encode("ascii"))]
        custom_auth = request.headers.get("authorization", "")
        # CIT's own MCP and REST clients have their own API keys. The
        # CIT dashboard and agent bearer tokens never cross this boundary.
        if re.fullmatch(r"Bearer lg_live_[A-Za-z0-9_-]+", custom_auth):
            headers.append((b"authorization", custom_auth.encode("ascii")))
        pooled = scope.get("state", {}).get(_POOL_KEY)
        connections = pooled or _Requests()
        client = connections.get()
        try:
            upstream = await client.send(client.build_request(
                request.method, target, headers=headers,
                content=None if request.method in {"GET", "HEAD"} else request.stream(),
            ), stream=True)
        except httpx.HTTPError:
            if not pooled:
                await connections.close()
            return await JSONResponse({"error": "The LinkedIn worker application is unavailable."},
                                      status_code=502)(scope, receive, send)

        response = StreamingResponse(upstream.aiter_raw(), status_code=upstream.status_code)
        response.raw_headers = _headers(upstream.headers.raw)
        try:
            return await response(scope, receive, send)
        finally:
            await upstream.aclose()
            if not pooled:
                await connections.close()
