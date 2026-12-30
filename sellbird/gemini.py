"""Text-only access to the Gemini Developer API."""

import os
import time
from dataclasses import dataclass
from urllib.parse import quote

import httpx
from dotenv import dotenv_values

from sellbird.workspace_home import current_home

DEFAULT_MODEL = "gemini-3.1-flash-lite"
_API = "https://generativelanguage.googleapis.com/v1beta/models"


def gemini_api_key() -> str:
    home = current_home()
    if home.hosted:
        return ""
    key = os.environ.get("GEMINI_API_KEY")
    if key is None:
        key = dotenv_values(home.root / ".env").get("GEMINI_API_KEY")
    return (key or "").strip()


class GeminiError(Exception):
    def __init__(self, message: str, *, kind: str = "request"):
        super().__init__(message)
        self.kind = kind


@dataclass(frozen=True)
class GeminiResult:
    text: str
    input_tokens: int
    output_tokens: int
    cached_tokens: int


class GeminiClient:
    def __init__(self, model: str = ""):
        self.model = model or DEFAULT_MODEL
        self._checked_key = ""
        self._checked_at = 0.0

    @property
    def model_url(self) -> str:
        return f"{_API}/{quote(self.model, safe='')}"

    async def preflight(self) -> None:
        key = gemini_api_key()
        if not key:
            raise GeminiError(
                "Gemini API key is missing. Add it in Set up → Sending and keys.", kind="setup"
            )
        if key == self._checked_key and time.monotonic() - self._checked_at < 300:
            return
        info = await self._request("GET", self.model_url, key, timeout=15)
        if "generateContent" not in (info.get("supportedGenerationMethods") or []):
            raise GeminiError(
                f"Gemini model {self.model} does not support text generation.", kind="setup"
            )
        self._checked_key = key
        self._checked_at = time.monotonic()

    async def generate(self, prompt: str, *, expect_json: bool, timeout: float) -> GeminiResult:
        key = gemini_api_key()
        if not key:
            raise GeminiError("Gemini API key is missing.", kind="setup")
        generation = {"maxOutputTokens": 8192}
        if expect_json:
            generation["responseMimeType"] = "application/json"
        try:
            data = await self._request("POST", self.model_url + ":generateContent", key, timeout, {
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": generation,
            })
        except GeminiError as e:
            if e.kind == "setup":
                self._checked_key = ""
            raise
        try:
            candidate = (data.get("candidates") or [{}])[0]
            parts = (candidate.get("content") or {}).get("parts") or []
            text = "".join(p.get("text") or "" for p in parts if not p.get("thought")).strip()
            if not text or candidate.get("finishReason") != "STOP":
                raise GeminiError("Gemini did not return a complete text response.")
            usage = data.get("usageMetadata") or {}
            return GeminiResult(
                text,
                int(usage.get("promptTokenCount") or 0),
                int(usage.get("candidatesTokenCount") or 0) + int(usage.get("thoughtsTokenCount") or 0),
                int(usage.get("cachedContentTokenCount") or 0),
            )
        except (AttributeError, IndexError, TypeError, ValueError):
            raise GeminiError("Gemini returned an invalid generation response.") from None

    async def _request(
        self, method: str, url: str, key: str, timeout: float, payload: dict | None = None
    ) -> dict:
        try:
            async with httpx.AsyncClient(follow_redirects=False, timeout=timeout) as client:
                res = await client.request(method, url, headers={"x-goog-api-key": key}, json=payload)
        except httpx.RequestError:
            raise GeminiError("Could not reach the Gemini API.", kind="transient") from None
        if res.status_code == 429:
            raise GeminiError("The Gemini API quota or rate limit was reached.", kind="usage_limit")
        if res.status_code in (400, 401, 403, 404):
            # The provider's error body can echo request or credential data.
            raise GeminiError(
                f"Gemini rejected the request (HTTP {res.status_code}). Check the API key and model.",
                kind="setup",
            )
        if res.status_code >= 500:
            raise GeminiError(f"The Gemini API returned HTTP {res.status_code}.", kind="transient")
        if res.status_code != 200:
            raise GeminiError(f"The Gemini API returned HTTP {res.status_code}.")
        try:
            data = res.json()
        except ValueError:
            data = None
        if not isinstance(data, dict):
            raise GeminiError("Gemini returned an invalid API response.")
        return data
