"""Application-role restrictions for shared-sign-in CRM requests.

The existing dashboard guard verifies the session and records its role first.
Private local bearer clients retain their existing authorization policy.
"""
from starlette.responses import JSONResponse


class CoreRoleGuard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("state", {}).get("view_as_actor_id") and scope.get("method") not in {"GET", "HEAD", "OPTIONS"}:
            return await JSONResponse({"error": "Return to your Super Admin account before making changes."}, status_code=403)(scope, receive, send)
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
                "discovery": ("/api/discover", "/api/companies/enrich", "/api/research", "/api/profile"),
                "outbound": ("/api/campaigns", "/api/outbox", "/api/drafts", "/api/texts", "/api/texting", "/api/sellbird", "/api/sending"),
                "inbound": ("/api/leads", "/api/mentions", "/api/conversations", "/api/inboxes"),
            }
            for module, prefixes in groups.items():
                if any(path == p or path.startswith(p + "/") or (p.endswith("enrich") and p in path) for p in prefixes):
                    required.append(module)
            if path.startswith("/api/prospects/") and path.endswith("/sent"):
                required.append("outbound")
            if "/enrich" in path or path.endswith("/contacts") and scope.get("method") == "POST":
                required.append("discovery")
            permissions = state.get("module_permissions", {})
            action = "visible" if scope.get("method", "GET") in {"GET", "HEAD", "OPTIONS"} else "edit"
            if any(access.get(module) is False or (module in permissions and (permissions[module].get("visible") is not True or permissions[module].get(action) is not True)) for module in required):
                return await JSONResponse({"error": "Your permissions do not allow this action. Read-only modules cannot be changed."}, status_code=403)(scope, receive, send)
        return await self.app(scope, receive, send)
