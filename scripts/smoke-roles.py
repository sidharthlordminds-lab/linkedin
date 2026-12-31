"""Role enforcement through actual HTTP routes in the isolated split fixture."""
from contextlib import closing
import uuid

import httpx

from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path

spec = spec_from_file_location("smoke_split", Path(__file__).with_name("smoke-split.py"))
split = module_from_spec(spec)
spec.loader.exec_module(split)
PASSWORD = "CIT-role-fixture-password-123!"
HEADERS = {"Origin": "https://cit.example.com", "Sec-Fetch-Site": "same-origin"}


def client(email, password=PASSWORD):
    c = httpx.Client(transport=split.LocalFrontend(), base_url="https://cit.example.com", timeout=60,
                     headers={"Sec-Fetch-Site": "same-origin"})
    csrf = c.get("/api/auth/csrf").json()["csrfToken"]
    r = c.post("/api/auth/callback/credentials", data={"csrfToken": csrf, "email": email,
        "password": password, "callbackUrl": "https://cit.example.com/dashboard"},
        headers={**HEADERS, "X-Auth-Return-Redirect": "1"})
    assert r.status_code == 200, (r.status_code, r.text[:300])
    assert c.get("/api/auth/session").json().get("user", {}).get("id")
    return c


def create(c, role):
    email = f"role-{uuid.uuid4().hex}@example.invalid"
    r = c.post("/api/admin/users", json={"name": "Role fixture", "email": email, "password": PASSWORD, "role": role}, headers=HEADERS)
    assert r.status_code == 201, (r.status_code, r.text)
    assert "password" not in r.json()["user"]
    return r.json()["user"]


def main():
    # smoke-split seeds ONLY the isolated fixture account/database.
    split.main()
    with closing(client("deployment-smoke@example.invalid", "CIT-split-test-password-123!")) as super_admin:
        super_session = super_admin.get("/api/auth/session").json()["user"]
        assert super_session["role"] == "super_admin" and super_session["isAdmin"] is True
        admin = create(super_admin, "admin")
        user = create(super_admin, "user")
        with closing(client(admin["email"])) as admin_client, closing(client(user["email"])) as user_client:
            admin_session = admin_client.get("/api/auth/session").json()["user"]
            assert admin_session["role"] == "admin" and admin_session["isAdmin"] is False
            assert admin_client.get("/api/companies").status_code == 200
            assert user_client.get("/api/companies").status_code == 401
            assert user_client.get("/api/admin/users").status_code == 403
            assert admin_client.patch("/api/setup/signups", json={"allowSignups": True}, headers=HEADERS).status_code == 403
            listing = admin_client.get("/api/admin/users").json()["users"]
            assert listing and all(u["role"] == "user" for u in listing)
            for role in ["admin", "super_admin"]:
                assert admin_client.post("/api/admin/users", json={"email": "forbidden@example.invalid", "password": PASSWORD, "role": role}, headers=HEADERS).status_code == 403
            assert admin_client.get(f"/api/admin/users/{super_session['id']}").status_code == 403
            assert admin_client.put(f"/api/admin/users/{admin['id']}", json={"role": "super_admin"}, headers=HEADERS).status_code == 403
            assert admin_client.put(f"/api/admin/users/{user['id']}", json={"role": "admin"}, headers=HEADERS).status_code == 403
            assert admin_client.put(f"/api/admin/users/{user['id']}", json={"isAdmin": True}, headers=HEADERS).status_code == 400
            created_user = create(admin_client, "user")
            assert admin_client.put(f"/api/admin/users/{created_user['id']}", json={"name": "Updated fixture"}, headers=HEADERS).status_code == 200
            assert admin_client.delete(f"/api/admin/users/{created_user['id']}", headers=HEADERS).status_code == 200
            assert super_admin.put(f"/api/admin/users/{super_session['id']}", json={"role": "user"}, headers=HEADERS).status_code == 403
            assert super_admin.delete(f"/api/admin/users/{super_session['id']}", headers=HEADERS).status_code == 403
            assert super_admin.put(f"/api/admin/users/{admin['id']}", json={"role": "user"}, headers=HEADERS).status_code == 200
            # Fresh database authorization revokes the old Admin cookie's
            # management access even if a JWT cache still has the old claim.
            assert admin_client.get("/api/admin/users").status_code == 403
            assert super_admin.patch("/api/setup/signups", json={"allowSignups": False}, headers=HEADERS).status_code == 200
    print("PASS: actual role sessions, Super Admin creates Admin, Admin creates/edits/deletes Users, direct escalation refusal, self/last-owner protection, settings restriction and immediate management revocation. No LinkedIn worker or publishing.")


if __name__ == "__main__":
    main()
