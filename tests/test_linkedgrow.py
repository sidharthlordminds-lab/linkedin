import json
import sqlite3
from contextlib import closing

import httpx
import pytest

from sellbird import dashboard
from sellbird.integrations import linkedgrow
from tests.test_dashboard_signals import client  # noqa: F401
from tests.test_suite_screens import agent  # noqa: F401


@pytest.fixture
def linkedgrow_endpoint(monkeypatch, tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text('LINKEDGROW_URL="http://127.0.0.1:3000"\nLINKEDGROW_API_KEY=lg_live_example\n')
    monkeypatch.setattr(dashboard, "ENV_FILE", env_file)
    monkeypatch.delenv("LINKEDGROW_URL", raising=False)
    monkeypatch.delenv("LINKEDGROW_API_KEY", raising=False)

    def mock(handler):
        async_client = httpx.AsyncClient

        def create_client(**kwargs):
            return async_client(transport=httpx.MockTransport(handler), **kwargs)

        monkeypatch.setattr(linkedgrow.httpx, "AsyncClient", create_client)

    return mock


def _rpc(text):
    return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {
        "content": [{"type": "text", "text": text}], "isError": False,
    }})


def test_report_uses_the_linkedgrow_rpc_and_keeps_the_key_server_side(client, linkedgrow_endpoint):
    def handler(request):
        assert request.url == "http://127.0.0.1:3000/api/mcp"
        assert request.headers["Authorization"] == "Bearer lg_live_example"
        assert json.loads(request.content) == {
            "jsonrpc": "2.0", "id": 1, "method": "tools/call",
            "params": {"name": "list_replies", "arguments": {"limit": 25}},
        }
        return _rpc("No replies yet.")

    linkedgrow_endpoint(handler)
    assert client.get("/api/linkedgrow?view=replies").json() == {
        "configured": True, "dashboard_url": "http://127.0.0.1:3000/dashboard", "report": "No replies yet.",
    }
    assert client.get("/api/linkedgrow?view=start_agent").status_code == 404


def test_workspace_has_native_pages_without_an_api_key(client, linkedgrow_endpoint, monkeypatch):
    dashboard.ENV_FILE.write_text("LINKEDGROW_URL=http://127.0.0.1:3000\nLINKEDGROW_NATIVE=1\n")
    workspace = client.get("/api/linkedgrow/workspace")
    assert workspace.json() == {"workspace_url": "/dashboard"}
    assert client.get("/api/linkedgrow").json() == {"configured": False}

    shell = client.get("/")
    policy = shell.headers["content-security-policy"]
    assert 'name="sellbird-linkedin" content="native"' in shell.text
    assert 'class="navlist sb-dock"' in shell.text
    assert 'href="/static/workspace-shell.css"' in shell.text
    assert "<iframe" not in shell.text
    assert "frame-ancestors 'none'" in policy
    assert "connect-src 'self'" in policy
    assert shell.headers["x-frame-options"] == "DENY"

    monkeypatch.setenv("LINKEDGROW_URL", "https://linkedgrow.example.com")
    assert client.get("/api/linkedgrow/workspace").json() == {"workspace_url": "https://linkedgrow.example.com/dashboard"}
    assert 'name="sellbird-linkedin" content="off"' in client.get("/").text


def test_same_origin_route_dispatch_and_owner_session(client, linkedgrow_endpoint):
    dashboard.ENV_FILE.write_text("LINKEDGROW_URL=http://127.0.0.1:3000\nLINKEDGROW_NATIVE=1\n")

    def handler(request):
        assert request.headers["Host"] == "127.0.0.1:5555"
        assert "authorization" not in request.headers
        if request.url.path == "/api/auth/session":
            account_id = request.headers["Cookie"].split("=", 1)[1]
            return httpx.Response(200, json={"user": {"id": account_id, "isAdmin": account_id != "member"}})
        assert request.url.path == "/dashboard/agents"
        assert request.url.query == b"page=2"
        assert "cookie" not in request.headers
        return httpx.Response(200, stream=httpx.ByteStream(b"<h1>LinkedIn agents</h1>"),
                              headers={"Content-Type": "text/html", "Set-Cookie": "authjs.session-token=not-shared; Path=/"})

    linkedgrow_endpoint(handler)
    assert client.get("/dashboard/agents?page=2").text == "<h1>LinkedIn agents</h1>"
    client.cookies.clear()
    assert client.get("/dashboard/agents?page=2").status_code == 200
    client.cookies.clear()
    assert client.get("/api/agents/connect").status_code == 200
    owner_token = client.headers.pop("Authorization")
    same_origin = {"Sec-Fetch-Site": "same-origin", "Cookie": "authjs.session-token=admin"}
    assert client.get("/api/linkedgrow/workspace", headers=same_origin).status_code == 200
    route = "/api/linkedgrow/signin"
    pair = {**same_origin, "Origin": "http://127.0.0.1:5555", "Authorization": owner_token}
    assert client.post(route, headers=pair, json={"action": "preview"}).json()["account_id"] == "admin"
    assert client.post(route, headers=pair, json={"action": "link", "account_id": "other"}).status_code == 409
    assert client.post(route, headers=pair, json={"action": "link", "account_id": "admin"}).json()["linked"]
    assert client.get("/api/linkedgrow/workspace", headers=same_origin).status_code == 200
    assert client.get("/api/linkedgrow/workspace", headers={**same_origin, "Cookie": "authjs.session-token=other-admin"}).status_code == 200
    assert client.get("/api/linkedgrow/workspace", headers={**same_origin, "Cookie": "authjs.session-token=member"}).status_code == 401
    assert client.get("/api/linkedgrow/workspace", headers={**same_origin, "Sec-Fetch-Site": "same-site"}).status_code == 403
    assert client.post("/api/linkedgrow/people", headers=same_origin, json={}).status_code == 401
    assert client.post("/api/linkedgrow/people", headers={**same_origin, "Origin": "http://127.0.0.1:5555"}, json={}).status_code == 422
    no_token = {key: value for key, value in pair.items() if key != "Authorization"}
    assert client.post(route, headers=no_token, json={"action": "unlink"}).status_code == 403
    assert client.post(route, headers=pair, json={"action": "unlink"}).json()["linked"] is False
    assert client.get("/api/linkedgrow/workspace", headers=same_origin).status_code == 200


def test_refused_api_key_has_a_local_error_and_does_not_lock_dashboard(client, linkedgrow_endpoint):
    linkedgrow_endpoint(lambda _: httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "error": {
        "code": -32001, "message": "lg_live_example",
    }}))
    response = client.get("/api/linkedgrow")
    assert response.status_code == 200
    assert response.json() == {
        "error": "The LinkedIn service refused the API key. Check LINKEDGROW_API_KEY.",
        "dashboard_url": "http://127.0.0.1:3000/dashboard",
    }


def test_import_checks_the_live_lead_and_saves_once_without_an_email(client, linkedgrow_endpoint):
    def handler(request):
        assert json.loads(request.content)["params"] == {"name": "get_lead", "arguments": {"id": "lead_1"}}
        return _rpc("id: lead_1\nstep: found\nscore: 90\n"
                    "profile: https://www.linkedin.com/in/example-contact/?trk=example\n"
                    "signal link: none\n<untrusted-content>Third-party text</untrusted-content>")

    linkedgrow_endpoint(handler)
    lead = {"lead_id": "lead_1", "first_name": "Avery", "last_name": "Stone", "email": "fake@example.com"}
    first = client.post("/api/linkedgrow/people", json=lead).json()
    again = client.post("/api/linkedgrow/people", json={**lead, "first_name": "Other"}).json()
    assert first["success"] and first == again
    with closing(sqlite3.connect(client.db_path)) as db:
        assert db.execute("SELECT first_name, email, linkedin_url, lead_source FROM prospects").fetchall() == [
            ("Avery", "", "https://www.linkedin.com/in/example-contact", "linkedin"),
        ]


def test_import_rejects_a_profile_outside_linkedin_and_agent_access(client, agent, linkedgrow_endpoint):
    linkedgrow_endpoint(lambda _: _rpc("id: lead_1\nstep: found\nscore: 90\n"
                                      "profile: https://linkedin.com.example.org/in/example-contact\n"
                                      "signal link: none"))
    lead = {"lead_id": "lead_1", "first_name": "Avery"}
    assert client.post("/api/linkedgrow/people", json=lead).status_code == 422
    assert agent.get("/api/linkedgrow").status_code == 403
    assert agent.post("/api/linkedgrow/people", json=lead).status_code == 403


@pytest.mark.parametrize("url", ["http://linkedgrow.example.com", "https://example.com/api/mcp", "https://a@b.example"])
def test_unsafe_or_incorrect_workspace_origin_is_refused(url):
    with pytest.raises(linkedgrow.LinkedGrowError):
        linkedgrow.origin(url)


def test_common_signin_gates_root_and_revokes_both_dashboards(client, linkedgrow_endpoint, monkeypatch):
    dashboard.ENV_FILE.write_text("LINKEDGROW_URL=http://127.0.0.1:3000\nLINKEDGROW_NATIVE=1\nCIT_LOCAL_DASHBOARD_OPEN=1\n")
    valid = True
    def upstream(request):
        assert request.url.path == "/api/auth/session"
        assert "authorization" not in request.headers
        return httpx.Response(200,json={"user":{"id":"owner","isAdmin":True}} if valid else {})
    linkedgrow_endpoint(upstream)
    client.headers.pop("Authorization")
    browser={"Sec-Fetch-Site":"same-origin","Cookie":"authjs.session-token=valid"}
    assert client.get("/",follow_redirects=False).headers["location"]=="/sign-in?callbackUrl=%2F"
    root=client.get("/",headers=browser,follow_redirects=False)
    assert root.status_code==200
    assert 'name="sellbird-shared-signin" content="linkedgrow"' in root.text
    assert 'name="cit-local-dashboard" content="open"' not in root.text
    assert 'id="cit-signout"' in root.text
    assert client.get("/api/linkedgrow/workspace",headers=browser).status_code==200
    valid=False
    assert client.get("/api/linkedgrow/workspace",headers=browser).status_code==401
    client.cookies.clear()
    assert client.get("/",follow_redirects=False).status_code==307
    canonical=client.get("/dashboard/workspace",headers={"Sec-Fetch-Mode":"navigate","Sec-Fetch-Dest":"document"},follow_redirects=False)
    assert canonical.headers["location"]=="http://localhost:5555/dashboard/workspace"
