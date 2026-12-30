"""Gemini engine integration with an isolated database and mocked HTTP."""

import json

import httpx
import pytest
import yaml

import sellbird.dashboard as dashboard
from sellbird.brain import BRAIN_STATUS_KEY, Brain
from sellbird.config import BrainConfig
from sellbird.gemini import DEFAULT_MODEL
from sellbird.state import StateManager
from tests.test_dashboard_signals import client  # noqa: F401


@pytest.mark.asyncio
async def test_engine_preflight_and_json_use_gemini(monkeypatch, tmp_path):
    requests = []

    def handler(request):
        requests.append(request)
        assert request.url.host == "generativelanguage.googleapis.com"
        assert request.headers["x-goog-api-key"] == "test-key"
        assert not request.url.query
        if request.method == "GET":
            assert request.url.path.endswith("/" + DEFAULT_MODEL)
            return httpx.Response(200, json={"supportedGenerationMethods": ["generateContent"]})
        payload = json.loads(request.content)
        assert request.url.path.endswith("/" + DEFAULT_MODEL + ":generateContent")
        assert "tools" not in payload
        assert payload["generationConfig"]["responseMimeType"] == "application/json"
        return httpx.Response(200, json={
            "candidates": [{"finishReason": "STOP", "content": {"parts": [
                {"thought": True, "text": "private reasoning"},
                {"text": '{"ready": true}'},
            ]}}],
            "usageMetadata": {"promptTokenCount": 12, "candidatesTokenCount": 8, "thoughtsTokenCount": 3},
        })

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    make_client = httpx.AsyncClient
    monkeypatch.setattr("sellbird.gemini.httpx.AsyncClient",
                        lambda **kwargs: make_client(transport=httpx.MockTransport(handler), **kwargs))
    state = StateManager(str(tmp_path / "state.db"))
    await state.init_db()
    brain = Brain(state, BrainConfig(provider="gemini"))
    assert await brain.preflight() == ""
    assert await brain.think_json("Check a sample", task="verification") == {"ready": True}
    assert [request.method for request in requests] == ["GET", "POST"]
    assert await state.get_usage_today("gemini") == 1
    assert await state.get_usage_today("claude") == 0
    usage = (await state.usage_by_provider())[0]
    assert (usage["provider"], usage["input_tokens"], usage["output_tokens"]) == ("gemini", 12, 11)
    assert not await brain.is_within_budget(max_daily_calls=1, max_percent=80)


@pytest.mark.asyncio
async def test_gemini_key_rejection_pauses_without_echoing_secrets(monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    make_client = httpx.AsyncClient
    transport = httpx.MockTransport(lambda request: httpx.Response(
        403, json={"error": {"message": "rejected test-key"}}
    ))
    monkeypatch.setattr("sellbird.gemini.httpx.AsyncClient",
                        lambda **kwargs: make_client(transport=transport, **kwargs))
    state = StateManager(str(tmp_path / "state.db"))
    await state.init_db()
    brain = Brain(state, BrainConfig(provider="gemini"))
    assert "HTTP 403" in await brain.preflight()
    status = json.loads(await state.get_setting(BRAIN_STATUS_KEY))
    assert status["status"] == "paused" and status["provider"] == "gemini"
    assert "test-key" not in status["reason"]


@pytest.mark.asyncio
async def test_gemini_rate_limit_pauses_new_generation_calls(monkeypatch, tmp_path):
    requests = []

    def handler(request):
        requests.append(request.method)
        if request.method == "GET":
            return httpx.Response(200, json={"supportedGenerationMethods": ["generateContent"]})
        return httpx.Response(429, json={"error": {"status": "RESOURCE_EXHAUSTED"}})

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    make_client = httpx.AsyncClient
    monkeypatch.setattr("sellbird.gemini.httpx.AsyncClient",
                        lambda **kwargs: make_client(transport=httpx.MockTransport(handler), **kwargs))
    state = StateManager(str(tmp_path / "state.db"))
    await state.init_db()
    brain = Brain(state, BrainConfig(provider="gemini"))
    assert await brain.think("sample") == ""
    assert await brain.think("another sample") == ""
    assert requests == ["GET", "POST"]
    assert not await brain.is_within_budget()
    status = json.loads(await state.get_setting(BRAIN_STATUS_KEY))
    assert status["kind"] == "usage_limit"


@pytest.mark.parametrize("key", ["test-key", "AQ.test-key"])
def test_dashboard_saves_engine_gemini_settings_without_echoing_key(client, monkeypatch, tmp_path, key):
    config = tmp_path / "sellbird.local.yaml"
    config.write_text("persona:\n  company: Example\nbrain:\n  provider: claude\n", encoding="utf-8")
    monkeypatch.setattr("sellbird.config._find_config_file", lambda: str(config))
    monkeypatch.setattr(dashboard, "ENV_FILE", tmp_path / ".env")
    # Register GEMINI_API_KEY with monkeypatch so it restores the process env
    # after the dashboard's normal dotenv reload.
    monkeypatch.setenv("GEMINI_API_KEY", "")
    api = "/api/settings/brain"
    assert client.post(api, json={"provider": "gemini"}).status_code == 400
    assert client.post(api, json={"provider": "gemini", "gemini_api_key": "bad\nkey"}).status_code == 400
    result = client.post(api, json={
        "provider": "gemini", "model": "gemini-3.1-flash-lite", "gemini_api_key": key,
    })
    assert result.json() == {"success": True}
    saved = yaml.safe_load(config.read_text(encoding="utf-8"))
    assert saved["brain"] == {"provider": "gemini", "model": "gemini-3.1-flash-lite"}
    assert saved["persona"] == {"company": "Example"}
    assert dashboard.ENV_FILE.read_text(encoding="utf-8") == f"GEMINI_API_KEY={key}\n"
    settings = client.get("/api/settings")
    assert settings.json()["gemini_api_key_set"] is True
    assert settings.json()["brain_provider"] == "gemini"
    assert key not in settings.text
    assert client.post(api, json={"provider": "gemini", "model": ""}).json() == {"success": True}
