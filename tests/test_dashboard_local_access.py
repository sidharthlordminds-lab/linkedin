from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from sellbird.dashboard_auth import DashboardGuard, TokenStore


def test_local_browser_can_open_without_token_but_other_origins_and_clients_cannot(tmp_path):
    app = FastAPI()
    app.add_middleware(DashboardGuard, store=TokenStore(tmp_path / "token"), local_browser_access=lambda: True)
    @app.get("/api/test")
    @app.post("/api/test")
    async def endpoint(request: Request):
        return {"principal": request.state.principal}
    with TestClient(app, base_url="http://127.0.0.1:5555", client=("127.0.0.1", 12345)) as client:
        assert client.get("/api/test", headers={"Sec-Fetch-Site":"same-origin"}).json() == {"principal":"user"}
        headers={"Sec-Fetch-Site":"same-origin", "Origin":"http://127.0.0.1:5555"}
        assert client.post("/api/test", headers=headers, json={}).status_code == 200
        assert client.post("/api/test", headers={"Sec-Fetch-Site":"same-origin"},json={}).status_code == 401
        assert client.get("/api/test").status_code == 401
        assert client.get("/api/test",headers={"Sec-Fetch-Site":"cross-site","Origin":"https://example.com"}).status_code == 403
        assert client.post("/api/test",headers=headers,content="bad").status_code == 415
        assert client.get("/api/test",headers={"Sec-Fetch-Site":"same-origin","Authorization":"Bearer invalid"}).status_code == 401
    with TestClient(app, base_url="http://127.0.0.1:5555",client=("192.168.1.50",12345)) as client:
        assert client.get("/api/test",headers={"Sec-Fetch-Site":"same-origin"}).status_code == 401


def test_direct_access_setting_is_read_before_dashboard_startup(tmp_path, monkeypatch):
    import sellbird.dashboard as dashboard
    monkeypatch.delenv("CIT_LOCAL_DASHBOARD_OPEN", raising=False)
    config = tmp_path / ".env"
    config.write_text("CIT_LOCAL_DASHBOARD_OPEN=1\n")
    monkeypatch.setattr(dashboard, "ENV_FILE", config)
    assert dashboard._local_browser_access() is True
    assert dashboard.dashboard_url(port=5555) == "http://127.0.0.1:5555/"
    monkeypatch.setenv("CIT_LOCAL_DASHBOARD_OPEN", "0")
    assert dashboard._local_browser_access() is False
