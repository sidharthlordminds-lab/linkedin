"""Application-role restrictions for shared-sign-in CRM requests.

The existing dashboard guard verifies the session and records its role first.
Private local bearer clients retain their existing authorization policy.
"""
from starlette.responses import JSONResponse


class CoreRoleGuard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("state", {}).get("application_role") == "admin":
            path = scope.get("path", "")
            restricted = any(path == prefix or path.startswith(prefix + "/")
                             for prefix in ("/api/settings", "/api/trulyinbox", "/api/agents/connect"))
            if restricted:
                return await JSONResponse({"error": "Only Super Admins can change instance connections or settings."}, status_code=403)(scope, receive, send)
        return await self.app(scope, receive, send)
