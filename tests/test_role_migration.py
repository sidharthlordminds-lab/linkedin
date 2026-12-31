"""Migration invariants against an isolated SQLite database, never live data."""
import sqlite3
from pathlib import Path

import pytest
import httpx
from starlette.responses import JSONResponse
from sellbird.application_roles import CoreRoleGuard

MIGRATION = (Path(__file__).resolve().parents[1] / "vendor/linkedgrow/docker/migrations/022_application_roles.sql").read_text()


def test_original_admin_is_promoted_and_other_accounts_keep_their_rank():
    with sqlite3.connect(":memory:") as db:
        db.executescript("CREATE TABLE users(id TEXT PRIMARY KEY,is_admin INTEGER,created_at INTEGER);")
        db.executemany("INSERT INTO users VALUES (?,?,?)", [("user", 0, 1), ("original", 1, 2), ("other-admin", 1, 3)])
        db.executescript(MIGRATION)
        assert db.execute("SELECT id,role,is_admin FROM users ORDER BY created_at").fetchall() == [
            ("user", "user", 0), ("original", "super_admin", 1), ("other-admin", "admin", 0)]
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("UPDATE users SET role='owner' WHERE id='user'")


def test_fresh_install_has_no_automatically_promoted_regular_user():
    with sqlite3.connect(":memory:") as db:
        db.executescript("CREATE TABLE users(id TEXT PRIMARY KEY,is_admin INTEGER,created_at INTEGER);")
        db.execute("INSERT INTO users VALUES ('existing-user',0,1)")
        db.executescript(MIGRATION)
        assert db.execute("SELECT role,is_admin,deletion_pending FROM users").fetchone() == ("user", 0, 0)


@pytest.mark.asyncio
async def test_crm_instance_settings_require_super_admin_after_session_verification():
    async def inner(scope, receive, send):
        return await JSONResponse({"ok": True})(scope, receive, send)

    for role, expected in [("admin", 403), ("user", 403), ("super_admin", 200), (None, 200)]:
        async def verified(scope, receive, send):
            scope.setdefault("state", {})["application_role"] = role
            return await CoreRoleGuard(inner)(scope, receive, send)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=verified), base_url="http://localhost") as client:
            assert (await client.post("/api/settings/env", json={})).status_code == expected
            assert (await client.post("/api/pane/code", json={})).status_code == expected
            assert (await client.get("/api/companies")).status_code == 200


def test_module_migration_defaults_and_atomic_access_history():
    migration = (Path(__file__).resolve().parents[1] / "vendor/linkedgrow/docker/migrations/023_module_access.sql").read_text(encoding="utf-8")
    with sqlite3.connect(":memory:") as db:
        db.executescript(migration)
        assert db.execute("SELECT role,module_key,enabled FROM application_module_access").fetchall() == [("user", "crm", 0)]
        db.execute("INSERT INTO application_module_access VALUES ('admin','content',0,'owner',1)")
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("INSERT INTO application_module_access VALUES ('super_admin','content',0,'owner',1)")
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("INSERT INTO application_module_access VALUES ('user','content',2,'owner',1)")


@pytest.mark.asyncio
@pytest.mark.parametrize("path,module", [('/api/companies','crm'),('/api/discover/run','discovery'),('/api/companies/abc/enrich','discovery'),('/api/outbox','outbound'),('/api/conversations','inbound')])
async def test_disabled_core_modules_refuse_verified_admin_requests(path, module):
    async def inner(scope, receive, send):
        return await JSONResponse({"ok": True})(scope, receive, send)
    for role, expected in [('admin',403),('super_admin',200),(None,200)]:
        async def verified(scope, receive, send):
            scope.setdefault('state', {}).update(application_role=role, module_access={module:False})
            return await CoreRoleGuard(inner)(scope, receive, send)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=verified),base_url='http://localhost') as c:
            assert (await c.get(path)).status_code == expected
