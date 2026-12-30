import importlib.util
import json
import io
import hashlib
import sqlite3
import tarfile
import zipfile
from pathlib import Path

import httpx
import pytest
from starlette.responses import JSONResponse, RedirectResponse

from sellbird.deployment import ProductionIngress, internal_linkedin_origin, public_origin


TOKEN = "t" * 64


def gateway(inner=None, transport=None):
    async def app(scope, receive, send):
        headers = {k.decode(): v.decode() for k, v in scope["headers"]}
        if scope["path"] == "/":
            return await RedirectResponse("http://localhost/sign-in")(scope, receive, send)
        # Model a downstream API guard: ingress must never grant an identity.
        if "cookie" not in headers:
            return await JSONResponse({"error": "Unauthorized"}, status_code=401)(scope, receive, send)
        return await JSONResponse({"headers": headers})(scope, receive, send)
    return ProductionIngress(inner or app, app_origin="https://cit.example.com",
        backend_origin="https://backend.example.com", database_token=TOKEN, transport=transport)


@pytest.mark.asyncio
async def test_gateway_preserves_cookie_auth_and_normalizes_only_after_provenance_checks():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=gateway()), base_url="https://backend.example.com") as c:
        r = await c.post("/api/companies", headers={"Origin": "https://cit.example.com", "Sec-Fetch-Site": "same-origin",
            "Cookie": "__Secure-authjs.session-token=test", "X-Forwarded-Host": "evil.example", "X-Cit-Admin": "true"})
        assert r.status_code == 200
        assert r.json()["headers"]["host"] == "localhost"
        assert r.json()["headers"]["origin"] == "http://localhost"
        assert "x-forwarded-host" not in r.json()["headers"]
        assert "x-cit-admin" not in r.json()["headers"]
        assert "no-store" in r.headers["cache-control"]
        assert (await c.post("/api/companies", headers={"Origin": "https://evil.example"})).status_code == 403
        assert (await c.post("/api/companies", headers={"Sec-Fetch-Site": "same-origin"})).status_code == 403
        assert (await c.get("/api/companies")).status_code == 401


@pytest.mark.asyncio
async def test_gateway_rejects_forged_host_and_cross_site_reads_and_remaps_local_redirect():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=gateway()), base_url="https://backend.example.com") as c:
        assert (await c.get("/api/health", headers={"Host": "evil.example"})).status_code == 400
        assert (await c.get("/api/health", headers={"Sec-Fetch-Site": "cross-site"})).status_code == 403
        r = await c.get("/")
        assert r.headers["location"] == "https://cit.example.com/sign-in"
        assert (await c.get("/dashboard")).status_code == 404
        # OAuth top-level callbacks still pass to the real handler, which checks state.
        r = await c.get("/api/google/callback", headers={"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"})
        assert r.status_code == 401


@pytest.mark.asyncio
async def test_database_bridge_requires_separate_server_credential_and_strips_control_headers():
    calls = []
    def database(request):
        calls.append(request)
        assert "authorization" not in request.headers
        assert "cookie" not in request.headers
        return httpx.Response(200, json={"results": []}, headers={"Set-Cookie": "bad=true", "Cache-Control": "public"})
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=gateway(transport=httpx.MockTransport(database))), base_url="https://backend.example.com") as c:
        for headers in [{}, {"Cookie": "admin=true"}, {"Authorization": "Bearer wrong"},
                        {"Authorization": "Bearer " + TOKEN, "Origin": "https://cit.example.com"}]:
            assert (await c.post("/v3/pipeline", headers=headers, json={})).status_code == 401
        r = await c.post("/v3/pipeline", headers={"Authorization": "Bearer " + TOKEN}, json={"requests": []})
        assert r.status_code == 200 and len(calls) == 1
        assert "set-cookie" not in r.headers and r.headers["cache-control"] == "no-store"
        assert (await c.post("/v3/pipeline", headers={"Authorization": "Bearer " + TOKEN}, content=b"x" * (8 * 1024 * 1024 + 1))).status_code == 413


def test_production_internal_origin_is_explicit_and_local_mode_is_unchanged(monkeypatch):
    assert public_origin("https://CIT.example.com:443/", "test") == "https://cit.example.com"
    monkeypatch.delenv("CIT_DEPLOYMENT_ROLE", raising=False)
    monkeypatch.setenv("CIT_LINKEDIN_INTERNAL_ORIGIN", "http://evil.example")
    assert internal_linkedin_origin() is None
    monkeypatch.setenv("CIT_DEPLOYMENT_ROLE", "backend")
    with pytest.raises(ValueError):
        internal_linkedin_origin()
    monkeypatch.setenv("CIT_LINKEDIN_INTERNAL_ORIGIN", "http://linkedgrow-app:3000")
    assert internal_linkedin_origin() == "http://linkedgrow-app:3000"
    for bad in ["http://example.com", "https://u:p@example.com", "https://example.com/path", "https://example.com?x=1"]:
        with pytest.raises(ValueError):
            public_origin(bad, "test")


def load_preparation():
    path = Path(__file__).resolve().parents[1] / "scripts" / "prepare-deployment.py"
    spec = importlib.util.spec_from_file_location("prepare_deployment", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_environment_validation_never_executes_env_and_never_overwrites_secrets(tmp_path):
    preparation = load_preparation()
    for bad in ['AUTH_SECRET=$(curl evil)', 'AUTH_SECRET=`evil`', 'AUTH_SECRET="quoted"', 'AUTH_SECRET=x\nAUTH_SECRET=y']:
        with pytest.raises(ValueError):
            preparation.read_env(bad)
    path = tmp_path / "private.env"
    preparation.write_private(path, {"AUTH_SECRET": "original"})
    with pytest.raises(FileExistsError):
        preparation.write_private(path, {"AUTH_SECRET": "replacement"})
    assert path.read_text() == "AUTH_SECRET=original\n"


def test_preparation_imports_original_keys_and_refuses_second_run(tmp_path, monkeypatch, capsys):
    preparation = load_preparation()
    backup = tmp_path / "backup"
    backup.mkdir()
    original = f"AUTH_SECRET={'a' * 64}\nENCRYPTION_KEY={'1' * 64}\n".encode()
    with tarfile.open(backup / "linkedin-runtime.tgz", "w:gz") as archive:
        member = tarfile.TarInfo("config/secrets.env")
        member.size = len(original)
        archive.addfile(member, io.BytesIO(original))
    out, frontend = tmp_path / "vm.env", tmp_path / "frontend.env"
    args = ["prepare", "--app-url", "https://cit.example.com", "--backend-url", "https://backend.example.com",
            "--email", "operator@example.com", "--backup-dir", str(backup), "--output", str(out), "--vercel-output", str(frontend)]
    import sys
    monkeypatch.setattr(sys, "argv", args)
    preparation.main()
    values = preparation.read_env(out.read_text())
    preparation.validate(values)
    assert values["AUTH_SECRET"] == "a" * 64
    assert values["ENCRYPTION_KEY"] == "1" * 64
    assert preparation.read_env(frontend.read_text())["TURSO_AUTH_TOKEN"] == values["CIT_DATABASE_TOKEN"]
    assert "a" * 64 not in capsys.readouterr().out
    assert b"\r\n" not in out.read_bytes()
    with pytest.raises(SystemExit):
        preparation.main()


def test_restore_validates_checksums_and_never_overwrites_existing_destinations(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location("restore_deployment", Path(__file__).resolve().parents[1] / "scripts/restore-deployment.py")
    restore = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(restore)
    monkeypatch.setattr(restore.os, "chown", lambda *args, **kwargs: None, raising=False)
    backup, destination = tmp_path / "backup", tmp_path / "restore"
    backup.mkdir()
    with tarfile.open(backup / "linkedin-runtime.tgz", "w:gz") as archive:
        for name in ["config/secrets.env", "db/data", "uploads/test.png", "profiles/Default/Cookies"]:
            content = b"fixture"
            member = tarfile.TarInfo(name)
            member.size = len(content)
            archive.addfile(member, io.BytesIO(content))
    crm = tmp_path / "crm.db"
    conn = sqlite3.connect(crm)
    conn.execute("CREATE TABLE test (id INTEGER)")
    conn.close()
    with zipfile.ZipFile(backup / "CIT-project.zip", "w") as archive:
        archive.write(crm, "CIT/data/sellbird.db")
        archive.writestr("CIT/.env", "PRIVATE=test\n")
    manifest = {"archives": {}}
    for name in ["linkedin-runtime.tgz", "CIT-project.zip"]:
        manifest["archives"][name] = {"sha256": hashlib.sha256((backup / name).read_bytes()).hexdigest()}
    (backup / "backup-manifest.json").write_text(json.dumps(manifest))
    restore.restore(backup, destination)
    assert (destination / "core-home/.env").read_text() == "PRIVATE=test\n"
    with pytest.raises(ValueError, match="empty"):
        restore.restore(backup, destination)
    (backup / "CIT-project.zip").write_bytes(b"corrupted")
    with pytest.raises(ValueError, match="checksum"):
        restore.restore(backup, tmp_path / "another-restore")


def test_nginx_renderer_uses_only_loopback_upstream_and_rejects_config_injection():
    spec = importlib.util.spec_from_file_location("render_nginx", Path(__file__).resolve().parents[1] / "scripts/render-nginx.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    config = module.render({"CIT_BACKEND_HOST": "cit-api.example.com", "COMPOSE_PROFILES": "", "CIT_BACKEND_PORT": "18555"})
    assert "proxy_pass http://127.0.0.1:18555;" in config
    assert "server_name cit-api.example.com;" in config
    for values in [{"CIT_BACKEND_HOST": "host;include evil;"},
                   {"CIT_BACKEND_HOST": "host", "CIT_BACKEND_PORT": "80"},
                   {"CIT_BACKEND_HOST": "host", "COMPOSE_PROFILES": "caddy"}]:
        with pytest.raises(ValueError):
            module.render(values)
