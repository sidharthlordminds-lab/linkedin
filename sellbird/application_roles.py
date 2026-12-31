"""Application-role restrictions for shared-sign-in CRM requests.

The existing dashboard guard verifies the session and records its role first.
Private local bearer clients retain their existing authorization policy.
"""
from starlette.responses import JSONResponse


class CoreRoleGuard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("state", {}).get("application_role") in {"admin", "user"}:
            path = scope.get("path", "")
            restricted = any(path == prefix or path.startswith(prefix + "/")
                             for prefix in ("/api/settings", "/api/trulyinbox", "/api/agents/connect", "/api/agent/access", "/api/pane", "/api/navigate/pass", "/api/sending-mode", "/api/sending/resume"))
            if restricted:
                return await JSONResponse({"error": "Only Super Admins can change instance connections or settings."}, status_code=403)(scope, receive, send)
        state = scope.get("state", {})
        if scope["type"] == "http" and state.get("application_role") in {"admin", "user"}:
            path = scope.get("path", "")
            access = state.get("module_access", {})
            required = []
            if path.startswith("/api/") and path not in {"/api/health", "/api/linkedgrow/workspace"}:
                required.append("crm")
            groups = {
                "discovery": ("/api/discover", "/api/companies/enrich", "/api/research"),
                "outbound": ("/api/campaigns", "/api/outbox", "/api/drafts", "/api/texts", "/api/sellbird/start"),
                "inbound": ("/api/leads", "/api/mentions", "/api/conversations"),
            }
            for module, prefixes in groups.items():
                if any(path == p or path.startswith(p + "/") or (p.endswith("enrich") and p in path) for p in prefixes):
                    required.append(module)
            if "/enrich" in path or path.endswith("/contacts") and scope.get("method") == "POST":
                required.append("discovery")
            if any(access.get(module) is False for module in required):
                return await JSONResponse({"error": "This module has been disabled by your Super Admin."}, status_code=403)(scope, receive, send)
        return await self.app(scope, receive, send)
