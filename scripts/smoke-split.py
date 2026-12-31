"""Exercise the isolated compose.smoke.yml stack; never starts a LinkedIn worker."""
import json
import os
import subprocess
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ["docker", "compose", "-p", "cit-split-check", "-f", str(ROOT / "deploy/compose.smoke.yml")]
if os.getenv("CIT_SMOKE_OVERRIDE"):
    COMPOSE += ["-f", str(Path(os.environ["CIT_SMOKE_OVERRIDE"]).resolve())]


class LocalFrontend(httpx.BaseTransport):
    """Model HTTPS browser cookie semantics while the local test listener is HTTP.

    The frontend-to-backend hop actually uses TLS and a dedicated test CA.
    """
    def __init__(self):
        self.inner = httpx.HTTPTransport()

    def handle_request(self, request):
        request.headers["host"] = "cit.example.com"
        mapped = httpx.Request(request.method,
            request.url.copy_with(scheme="http", host="127.0.0.1", port=18556),
            headers=request.headers, content=request.read())
        return self.inner.handle_request(mapped)

    def close(self):
        self.inner.close()


def main():
    subprocess.run(COMPOSE + ["up", "-d", "--no-build"], check=True)
    # Seed ONLY the fixed isolated fixture database. It has never held user data.
    seed = """
const {createClient}=require('@libsql/client'); const bcrypt=require('bcryptjs');
(async()=>{const db=createClient({url:'http://linkedgrow-db:8080'});
await db.execute({sql:'INSERT INTO users (id,email,name,password,is_admin,role,plan) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET password=excluded.password,role=excluded.role,is_admin=excluded.is_admin',args:['deployment-smoke','deployment-smoke@example.invalid','Deployment test',await bcrypt.hash('CIT-split-test-password-123!',10),1,'super_admin','business']});
await db.execute(\"UPDATE instance_settings SET setup_completed=1,app_url='https://cit.example.com' WHERE id=1\");
console.log('Isolated fixture account ready');})();
"""
    with httpx.Client(transport=LocalFrontend(), base_url="https://cit.example.com", headers={"Sec-Fetch-Site": "same-origin"}, timeout=60) as c:
        for _ in range(50):
            try:
                if c.get("/api/health").status_code == 200:
                    break
            except httpx.HTTPError:
                pass
            time.sleep(2)
        else:
            raise RuntimeError("Isolated split stack did not become healthy")
        subprocess.run(COMPOSE + ["exec", "-T", "frontend", "node", "-e", seed], check=True)
        assert c.get("/cit-release").json()["role"] == "frontend"
        assert c.get("/api/health").json()["release"] == "check"
        assert c.get("/api/companies").status_code == 401
        csrf = c.get("/api/auth/csrf").json()["csrfToken"]
        login = c.post("/api/auth/callback/credentials", data={"csrfToken": csrf,
            "email": "deployment-smoke@example.invalid", "password": "CIT-split-test-password-123!",
            "callbackUrl": "https://cit.example.com/dashboard"}, headers={"Origin": "https://cit.example.com",
            "Sec-Fetch-Site": "same-origin", "X-Auth-Return-Redirect": "1"})
        assert login.status_code == 200, (login.status_code, login.text[:150])
        session = c.get("/api/auth/session").json()
        assert session.get("user", {}).get("isAdmin") is True, "Common sign-in failed"
        dashboard = c.get("/dashboard")
        assert dashboard.status_code == 200, (dashboard.status_code, dashboard.text[:120])
        assert c.get("/api/companies").status_code == 200, "Core did not validate the same session"
        assert c.get("/static/app.css").status_code == 200
        mutation_headers = {"Origin": "https://cit.example.com", "Sec-Fetch-Site": "same-origin"}
        post = c.post("/api/posts", json={"content": "Isolated deployment smoke draft. Never publish.", "status": "draft"}, headers=mutation_headers)
        assert post.status_code in (200, 201), (post.status_code, post.text[:200])
        uploaded = c.post("/api/media", data={"detached": "1"}, files={"file": ("cit-test.png",
            (ROOT / "vendor/linkedgrow/public/cit-icon-192.png").read_bytes(), "image/png")}, headers=mutation_headers)
        assert uploaded.status_code == 200, (uploaded.status_code, uploaded.text[:200])
        media_url = uploaded.json()["upload"]["url"]
        assert media_url.startswith("/uploads/")
        assert c.get(media_url).status_code == 200
        assert c.post("/api/posts", json={"content": "Must be refused"}, headers={"Origin": "https://evil.example"}).status_code == 403
    print(json.dumps({"splitSmokePassed": True, "checks": ["frontend release", "VM health", "anonymous refusal",
        "secure common sign-in", "server-rendered dashboard via protected database bridge", "CRM session",
        "legacy CSS", "draft save", "image upload/readback", "cross-origin refusal"], "published": False}))


if __name__ == "__main__":
    main()
