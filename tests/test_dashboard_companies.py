"""The Companies tab: fit and status on /api/companies, one company's
profile card, and the company register download."""

import asyncio
import sqlite3
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import sellbird.config as sellbird_config
import sellbird.dashboard as dash
from sellbird.signals import seed_signal_catalog
from sellbird.state import StateManager

ORIGIN = "http://127.0.0.1:5555"
CONFIG = SimpleNamespace(
    icp=SimpleNamespace(industries=["forging company"], titles=["Managing Director"],
                        hiring_signals=["Forklift Operator"]),
    compliance=SimpleNamespace(do_not_contact=["blocked.example"]),
)


@pytest.fixture
def env(tmp_path, monkeypatch):
    (tmp_path / "data").mkdir()
    db = tmp_path / "data" / "sellbird.db"
    monkeypatch.setattr(dash, "ENV_FILE", tmp_path / ".env")
    monkeypatch.setattr(dash, "DB_PATH", db)
    monkeypatch.setattr(dash, "PID_FILE", tmp_path / "data" / "sellbird.pid")
    monkeypatch.setattr(dash, "LOG_FILE", tmp_path / "data" / "sellbird.log")
    monkeypatch.setattr(sellbird_config, "load_config", lambda *a, **k: CONFIG)
    dash.token_store.configure(tmp_path / "data" / "dashboard-token")

    async def _init():
        state = StateManager(db_path=str(db))
        await state.init_db()
        await seed_signal_catalog(state)
    asyncio.run(_init())
    with sqlite3.connect(db) as c:
        c.executemany(
            "INSERT INTO companies (id, name, domain, website, industry, location, source, source_url) "
            "VALUES (?, ?, ?, ?, ?, ?, 'discover:test', ?)",
            [("c1", "Acme Forge", "acme.example", "https://acme.example", "forging company",
              "Springfield", "https://search.example/r1"),
             ("c2", "Quiet Mill", "quiet.example", "", "magazine", "Springfield", ""),
             ("c3", "Blocked Co", "blocked.example", "", "forging company", "Springfield", "")])
        c.execute("INSERT INTO prospects (id, company_id, first_name, last_name, title, email, "
                  "email_status, status) VALUES ('p1', 'c1', 'Nora', 'Vale', 'Managing Director', "
                  "'nora@acme.example', 'verified', 'new')")
        c.execute("INSERT INTO observations (id, company_id, prospect_id, signal_code, value_text, "
                  "evidence_url) VALUES ('o1', 'c1', '', 'HIRING_ROLE', 'Forklift Operator', "
                  "'https://acme.example/careers')")
    return {"token": dash.token_store.get()}


@pytest.fixture
def client(env):
    with TestClient(dash.app, base_url=ORIGIN,
                    headers={"Authorization": f"Bearer {env['token']}"}) as c:
        yield c


def test_companies_carry_fit_and_status_best_fit_first(client):
    rows = client.get("/api/companies").json()
    assert [r["id"] for r in rows] == ["c1", "c2", "c3"]
    acme = rows[0]
    assert acme["fit"] == 100
    assert "hiring: forklift operator" in acme["fit_reasons"]
    assert acme["register_status"] == "Ready"
    assert rows[2]["register_status"] == "Excluded" and rows[2]["fit"] == 0


def test_profile_has_register_row_and_observations(client):
    data = client.get("/api/companies/c1/profile").json()
    assert data["company"]["domain"] == "acme.example"
    assert data["register"]["status"] == "Ready"
    assert data["register"]["why_selected"].startswith("Found via discover:test; sector: forging company")
    assert [o["signal_code"] for o in data["observations"]] == ["HIRING_ROLE"]
    assert client.get("/api/companies/nope/profile").status_code == 404


def test_register_csv_lists_every_company(client):
    resp = client.get("/api/export/companies.csv")
    assert resp.status_code == 200
    assert "company-register.csv" in resp.headers["content-disposition"]
    lines = resp.text.lstrip("﻿").splitlines()
    assert lines[0].startswith("company,website,sector,area,fit,why_selected,status")
    assert len(lines) == 4
    assert "Quiet Mill" in resp.text and "Not processed yet" in resp.text


def test_best_fit_first_across_more_than_the_page_cap(client, monkeypatch):
    monkeypatch.setattr(dash, "COMPANIES_TAB_LIMIT", 2)
    rows = client.get("/api/companies").json()
    assert [r["id"] for r in rows] == ["c1", "c2"]


def test_register_export_failure_is_an_error(client, monkeypatch):
    import sellbird.register as register

    async def broken(*a, **k):
        raise RuntimeError("boom")
    monkeypatch.setattr(register, "build_register", broken)
    assert client.get("/api/export/companies.csv").status_code == 500


def test_enrich_cited_only_and_preserve_on_quota_error(client, monkeypatch):
    from sellbird import company_research as research
    from sellbird.gemini import GeminiClient, GeminiError

    monkeypatch.setattr(research, "gemini_api_key", lambda: "test")

    async def fake(self, method, url, key, timeout, payload):
        assert payload["tools"] == [{"google_search": {}}]
        assert "Acme Forge" in str(payload) and "New City" in str(payload)
        return {"candidates": [{"finishReason": "STOP", "groundingMetadata": {
            "groundingChunks": [{"web": {"uri": "https://acme.example/about"}},
                                {"web": {"uri": "javascript:bad"}}],
            "groundingSupports": [
                {"segment": {"text": "Acme office phone"}, "groundingChunkIndices": [0]},
                {"segment": {"text": "Avoid"}, "groundingChunkIndices": [-1, 1, 7]}]}}]}

    monkeypatch.setattr(GeminiClient, "_request", fake)
    path = "/api/companies/c1/enrich"
    response = client.post(path, json={"city": "New City", "provider": "gemini"})
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert [f["text"] for f in result["facts"]] == ["Acme office phone"]

    async def quota(*args):
        raise GeminiError("quota", kind="usage_limit")

    monkeypatch.setattr(GeminiClient, "_request", quota)
    assert client.post(path, json={"provider":"gemini"}).json()["kind"] == "usage_limit"
    row = next(r for r in client.get("/api/companies").json() if r["id"] == "c1")
    assert row["research"] == result
    assert row["contact_count"] == 1
    assert client.post("/api/companies/unknown/enrich", json={}).status_code == 404


def test_cloudflare_search_sources(client, monkeypatch):
    import json
    import httpx
    from sellbird import cloudflare_research as cf

    monkeypatch.setattr(cf.SecretStore, "get", lambda self, ref, key: None if ref == "enrich:exa" else "a"*32)
    calls = []

    async def post(self, url, **kwargs):
        calls.append(url)
        request = httpx.Request("POST", url)
        if "exa.ai" in url:
            assert "Authorization" not in kwargs["headers"]
            result = {"result": {"content": [{"type": "text", "text":
                "Title: Acme Forge\nURL: https://acme.example/about\nHighlights:\nSpringfield office 1234567890"}]}}
            return httpx.Response(200, text="event: message\ndata: "+json.dumps(result), request=request)
        assert "api.cloudflare.com" in url
        facts = [{"type": "Phone", "value": "1234567890", "id": 0},
                 {"type": "Email", "value": "fake@acme.example", "id": 0},
                 {"type": "Phone", "value": "1234567890", "id": -1}]
        return httpx.Response(200, request=request, json={"choices": [{"message": {"content": json.dumps(facts)}}]})

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    path = "/api/companies/c1/enrich"
    result = client.post(path, json={}).json()["result"]
    assert result["provider"] == "cloudflare" and result["search"] == "Exa"
    assert len(result["facts"]) == 1
    assert result["facts"][0]["url"] == "https://acme.example/about"
    assert client.post(path, json={"provider":"saved"}).json()["result"]["facts"] == result["facts"]
    assert len(calls) == 3
    assert client.post(path, json={"provider":"saved","city":"Another"}).json()["kind"] == "missing"
    assert client.post(path, json={"provider":"unsupported"}).status_code == 422


def test_exa_quota_and_name_mismatch():
    import httpx
    from sellbird.cloudflare_research import ResearchError, extract, parse_search
    with pytest.raises(ResearchError, match="rate limited"):
        parse_search(httpx.Response(200, json={"result":{"isError":True,"content":[]}}))
    assert not extract('[{"type":"Phone","value":"1234567890","id":0}]',
                       [{"url":"https://example.org","text":"Acme Dental Centre Springfield 1234567890"}],
                       "Acme Dental Clinic","Springfield")


def test_osm_batch_uses_only_matching_ids_and_preserves_ai(client, monkeypatch):
    import httpx
    import json
    with sqlite3.connect(dash.DB_PATH) as db:
        db.execute("UPDATE companies SET external_id='osm:node/123' WHERE id='c1'")
        db.execute("UPDATE companies SET external_id='osm:node/456' WHERE id='c2'")
        db.execute("INSERT INTO settings(key,value) VALUES('company_research:c1',?)",
                   (json.dumps({"facts": []}),))

    async def read(self, url, params):
        assert url == "https://api.openstreetmap.org/api/0.6/nodes.json"
        assert params == {"nodes": "123,456"}
        return httpx.Response(200, request=httpx.Request("GET", url), json={"elements": [
            {"type": "node", "id": 123, "tags": {"name": "Acme Forge", "contact:email": "office@acme.example",
                "contact:mobile": "1234567890", "contact:instagram": "acme", "website": "https://acme.example"}},
            {"type": "node", "id": 456, "tags": {"name": "Other firm", "phone": "1111111111"}}]})

    monkeypatch.setattr(httpx.AsyncClient, "get", read)
    path = "/api/companies/enrich-osm"
    res = client.post(path, json={"ids": ["c1", "c1", "c2", "c3"]})
    assert res.json() == {"success": True, "checked": 1, "contacts": 1, "skipped": 2}
    rows = {row["id"]: row for row in client.get("/api/companies").json()}
    assert rows["c1"]["research"] == {"facts": []}
    assert rows["c1"]["osm"]["fields"] == {
        "Mobile": "1234567890", "Instagram": "acme", "Website": "https://acme.example",
        "Email": "office@acme.example"}
    assert "osm" not in rows["c2"]
    assert client.post(path, json={"ids": []}).status_code == 422
    assert client.post(path, json={"ids": ["c1"] * 51}).status_code == 422


def test_osm_metadata_is_not_contact_information():
    from sellbird.osm_research import details
    result = details({"type": "node", "id": 42, "lat": 1, "lon": 2,
                      "tags": {"addr:full": "10 Main St", "operator": "Acme", "opening_hours": "24/7"}})
    assert not result["has_contact"]
    assert result["fields"]["Coordinates"] == "1, 2"


def test_review_contact_and_fit(client):
    path = "/api/companies/c2/contacts"
    assert client.post(path,json={}).status_code == 400
    assert client.post(path,json={"email":"bad"}).status_code == 400
    assert client.post(path,json={"phone":"123"}).status_code == 400
    assert client.post(path,json={"email":"NORA@acme.example"}).status_code == 409
    assert client.post("/api/companies/nope/contacts",json={"phone":"9000001234"}).status_code == 404
    data = {"phone":"+91 90000 01234", "notes":"Branch A", "sources":["https://example.org/source"]}
    res = client.post(path,json=data)
    assert res.status_code == 200, res.text
    assert client.post(path,json={"phone":"9000001234"}).status_code == 409
    person, = client.get(path).json()
    assert person["phone"] == data["phone"] and not person["phone_verified"]
    assert person["source_url"] == data["sources"][0]
    row = next(c for c in client.get("/api/companies").json() if c["id"] == "c2")
    assert row["fit"] == 5 and row["contact_count"] == 1
    assert client.post(path,json={"name":"Alex Smith","email":"alex@example.org","title":"Managing Director"}).status_code == 200
    row = next(c for c in client.get("/api/companies").json() if c["id"] == "c2")
    assert row["fit"] == 30 and row["contact_count"] == 2
    assert all(not p["email_verified"] for p in client.get(path).json())
    with sqlite3.connect(dash.DB_PATH) as db:
        assert db.execute("select count(*) from outbox").fetchone()[0] == 0
        assert db.execute("select count(*) from consents").fetchone()[0] == 0


def test_cloudflare_google_search_and_cache(client, monkeypatch):
    import json
    import httpx
    from sellbird import cloudflare_research as cf
    monkeypatch.setattr(cf.SecretStore, "get", lambda self, ref, key: "a"*32)
    calls = []
    async def post(self, url, **kwargs):
        calls.append(url)
        request = httpx.Request("POST", url)
        if "serper.dev" in url:
            assert kwargs["headers"]["X-API-KEY"] == "a"*32
            assert "Acme Forge" in kwargs["json"]["q"]
            return httpx.Response(200, request=request, json={"organic":[{
                "title":"Acme Forge Springfield", "link":"https://acme.example/contact",
                "snippet":"Office phone 1234567890"}]})
        assert "api.cloudflare.com" in url
        return httpx.Response(200, request=request, json={"choices":[{"message":{"content":json.dumps([
            {"id":0,"type":"Phone","value":"1234567890"},
            {"id":0,"type":"Email","value":"invented@acme.example"}])}}]})
    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    path = "/api/companies/c1/enrich"
    response = client.post(path, json={"provider":"google"})
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert result["search"] == "Google Search via Serper"
    assert result["provider"] == "cloudflare"
    assert len(result["facts"]) == 1
    assert result["facts"][0]["url"] == "https://acme.example/contact"
    assert client.post(path, json={"provider":"saved"}).json()["result"]["facts"] == result["facts"]
    assert len(calls) == 3
    async def quota(self, url, **kwargs):
        return httpx.Response(429, request=httpx.Request("POST",url))
    monkeypatch.setattr(httpx.AsyncClient, "post", quota)
    assert client.post(path, json={"provider":"google"}).json()["kind"] == "usage_limit"
    saved = next(r for r in client.get("/api/companies").json() if r["id"] == "c1")
    assert saved["research"]["facts"] == result["facts"]


def test_google_search_requires_key_and_rejects_invalid_sources(client, monkeypatch):
    import httpx
    from sellbird import cloudflare_research as cf
    monkeypatch.setattr(cf.SecretStore, "get", lambda self, ref, key: None if ref == "enrich:serper" else "a"*32)
    response = client.post("/api/companies/c1/enrich", json={"provider":"google"})
    assert response.json()["kind"] == "setup"
    assert "Serper" in response.json()["error"]
    assert cf.parse_google_search(httpx.Response(200,json={"organic":[
        {"link":"javascript:alert(1)"}, {"link":"https://user:pass@example.org"}, None]})) == []
    assert cf.parse_google_search(httpx.Response(200,json={"organic":[]})) == []
    with pytest.raises(cf.ResearchError):
        cf.parse_google_search(httpx.Response(200,json={"message":"invalid"}))


def test_serper_key_can_be_saved_without_echoing_secret(client):
    import os
    key = "serper-test-value"
    old = os.environ.get("SERPER_API_KEY")
    try:
        response = client.post("/api/settings/env", json={"SERPER_API_KEY": key})
        assert response.json()["success"]
        assert os.environ["SERPER_API_KEY"] == key
        settings = client.get("/api/settings")
        assert settings.json()["serper_api_key_set"] is True
        assert key not in settings.text
    finally:
        if old is None:
            os.environ.pop("SERPER_API_KEY", None)
        else:
            os.environ["SERPER_API_KEY"] = old
