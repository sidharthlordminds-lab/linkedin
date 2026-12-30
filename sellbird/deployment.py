"""Explicit production ingress. Local dashboard protections remain unchanged.

The public TLS proxy forwards to this app on the private Docker network. Only
the configured frontend Origin may mutate browser state. Host/Origin are then
normalised for the existing loopback-only dashboard and its session verifier.
No identity is granted here: normal API/session guards still run downstream.
"""
from __future__ import annotations

import hmac
import os
import re
from urllib.parse import urlsplit

import httpx
from starlette.responses import JSONResponse, StreamingResponse

DATABASE_PATHS = frozenset({"/v2/pipeline", "/v3/pipeline", "/v2/cursor", "/v3/cursor"})
_UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}
_HOP = {b"connection", b"keep-alive", b"transfer-encoding", b"upgrade", b"proxy-authenticate", b"proxy-authorization", b"te", b"trailer"}


def public_origin(value: str, name: str) -> str:
    url = urlsplit(value)
    if (url.scheme != "https" or not url.hostname or url.username is not None
            or url.password is not None or url.path not in ("", "/") or url.query or url.fragment):
        raise ValueError(f"{name} must be an HTTPS origin without a path or credentials")
    if url.port == 0:
        raise ValueError(f"{name} has an invalid port")
    host = url.hostname.encode("idna").decode("ascii").lower()
    if not re.fullmatch(r"[a-z0-9.-]+|[0-9a-f:]+", host):
        raise ValueError("Invalid deployment hostname")
    authority = f"[{host}]" if ":" in host else host
    if url.port and url.port != 443:
        authority += f":{url.port}"
    return "https://" + authority


def internal_linkedin_origin() -> str | None:
    if os.getenv("CIT_DEPLOYMENT_ROLE") != "backend":
        return None
    # Fixed Compose service, not a browser-provided address or a setting in the UI.
    value = os.getenv("CIT_LINKEDIN_INTERNAL_ORIGIN", "http://linkedgrow-app:3000")
    if value != "http://linkedgrow-app:3000":
        raise ValueError("Unexpected CIT_LINKEDIN_INTERNAL_ORIGIN")
    return value


class ProductionIngress:
    def __init__(self, app, *, app_origin: str, backend_origin: str, database_token: str,
                 database_url: str = "http://linkedgrow-db:8080", transport=None):
        self.app = app
        self.app_origin = public_origin(app_origin, "APP_URL")
        self.backend_origin = public_origin(backend_origin, "CIT_BACKEND_ORIGIN")
        if self.app_origin == self.backend_origin:
            raise ValueError("Frontend and backend origins must differ")
        if not re.fullmatch(r"[A-Za-z0-9_-]{43,128}", database_token):
            raise ValueError("CIT_DATABASE_TOKEN must be at least 43 characters")
        self.database_token = database_token
        self.database_url = database_url
        self.transport = transport

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        raw = scope.get("headers", [])
        values = lambda name: [v.decode("latin1") for k, v in raw if k.lower() == name]
        path = scope["path"]
        method = scope["method"]
        hosts = values(b"host")
        allowed_hosts = {urlsplit(self.backend_origin).netloc, "localhost"}
        if len(hosts) != 1 or hosts[0] not in allowed_hosts:
            return await JSONResponse({"error": "Invalid deployment host"}, status_code=400)(scope, receive, send)

        # LibSQL's HTTP protocol is for Vercel SERVER rendering only. A separate
        # random token is required; neither cookies nor forwarded headers grant it.
        if path in DATABASE_PATHS:
            authorization = values(b"authorization")
            expected = f"Bearer {self.database_token}"
            if (method != "POST" or len(authorization) != 1
                    or not hmac.compare_digest(authorization[0].encode("latin1"), expected.encode("ascii"))
                    or values(b"origin") or values(b"sec-fetch-site")):
                return await JSONResponse({"error": "Unauthorized"}, status_code=401)(scope, receive, send)
            return await self.database_request(scope, receive, send)

        origins = values(b"origin")
        sites = values(b"sec-fetch-site")
        if origins and origins != [self.app_origin]:
            return await JSONResponse({"error": "Cross-origin request refused"}, status_code=403)(scope, receive, send)
        navigation = method in {"GET", "HEAD"} and values(b"sec-fetch-mode") == ["navigate"] and values(b"sec-fetch-dest") == ["document"]
        if sites and sites not in (["same-origin"], ["none"]) and not navigation:
            return await JSONResponse({"error": "Cross-site request refused"}, status_code=403)(scope, receive, send)
        if method in _UNSAFE and sites and origins != [self.app_origin]:
            return await JSONResponse({"error": "Origin required"}, status_code=403)(scope, receive, send)

        # Expose only the legacy shell, its files, and backend API/media routes.
        # Next.js page rendering is served by Vercel, never by this ingress.
        if path != "/" and not path.startswith(("/api/", "/static/", "/uploads/")):
            return await JSONResponse({"error": "Not found"}, status_code=404)(scope, receive, send)
        blocked = {b"host", b"origin", b"forwarded", b"x-forwarded-host", b"x-forwarded-proto", b"x-forwarded-for", b"x-real-ip"}
        headers = [(k, v) for k, v in raw if k.lower() not in blocked and not k.lower().startswith(b"x-cit-")]
        headers.append((b"host", b"localhost"))
        if origins:
            headers.append((b"origin", b"http://localhost"))
        inner = {**scope, "headers": headers, "scheme": "http", "server": ("localhost", 80)}

        async def public_response(message):
            if message["type"] == "http.response.start":
                cleaned = []
                for key, value in message.get("headers", []):
                    if key.lower() == b"location" and value.startswith(b"http://localhost/"):
                        value = self.app_origin.encode() + value[len(b"http://localhost"):]
                    cleaned.append((key, value))
                # The main shell contains private counters after login. Do not
                # allow Vercel/CDN caches to share authenticated responses.
                if path == "/" or path.startswith("/api/"):
                    cleaned = [(k, v) for k, v in cleaned if k.lower() != b"cache-control"]
                    cleaned.append((b"cache-control", b"private, no-store"))
                message = {**message, "headers": cleaned}
            await send(message)
        return await self.app(inner, receive, public_response)

    async def database_request(self, scope, receive, send):
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body.extend(message.get("body", b""))
            if len(body) > 8 * 1024 * 1024:
                return await JSONResponse({"error": "Request too large"}, status_code=413)(scope, receive, send)
            if not message.get("more_body"):
                break
        try:
            async with httpx.AsyncClient(transport=self.transport, trust_env=False, timeout=30) as client:
                response = await client.post(self.database_url + scope["path"], content=bytes(body),
                                             headers={"Content-Type": "application/json"})
        except httpx.HTTPError:
            return await JSONResponse({"error": "Database bridge unavailable"}, status_code=503)(scope, receive, send)
        # SQLite results can contain secrets. Never cache them or relay cookies,
        # redirects, database authentication or other upstream control headers.
        return await StreamingResponse(iter([response.content]), status_code=response.status_code,
            headers={"Cache-Control": "no-store", "Content-Type": response.headers.get("content-type", "application/json")})(scope, receive, send)


def create_app():
    if os.getenv("CIT_DEPLOYMENT_ROLE") != "backend":
        raise RuntimeError("The production server requires CIT_DEPLOYMENT_ROLE=backend")
    from sellbird.home import seed_home
    from sellbird.paths import PROJECT_ROOT, PACKAGE_ROOT
    seed_home(PROJECT_ROOT, PACKAGE_ROOT)
    from sellbird.dashboard import app
    return ProductionIngress(app, app_origin=os.environ["APP_URL"],
        backend_origin=os.environ["CIT_BACKEND_ORIGIN"], database_token=os.environ["CIT_DATABASE_TOKEN"])
