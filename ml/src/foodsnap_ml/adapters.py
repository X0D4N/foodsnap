"""Provider adapters behind one interface. Each reads its API key from an environment variable."""

import os
from dataclasses import dataclass
from typing import Any, Protocol

from .errors import ConfigError, TransportError
from .transport import Transport

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
ANTHROPIC_API_VERSION = "2023-06-01"
GEMINI_URL_TEMPLATE = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MAX_OUTPUT_TOKENS = 2048


@dataclass(frozen=True)
class ProviderSpec:
    name: str
    model: str | None
    api_key_env: str
    timeout_s: float


@dataclass(frozen=True)
class Usage:
    input_tokens: int | None
    output_tokens: int | None


class VlmAdapter(Protocol):
    spec: ProviderSpec

    def complete(
        self,
        image_b64: str,
        mime: str,
        instructions: str,
        previous: str | None = None,
        repair_note: str | None = None,
    ) -> tuple[str, Usage]: ...


def _read_key(spec: ProviderSpec, env: dict[str, str]) -> str:
    key = env.get(spec.api_key_env, "")
    if not key:
        raise ConfigError(f"{spec.name}: environment variable {spec.api_key_env} is not set")
    return key


def _require_model(spec: ProviderSpec) -> str:
    if not spec.model:
        raise ConfigError(f"{spec.name}: no model ID configured in config/providers.yaml")
    return spec.model


class AnthropicAdapter:
    def __init__(self, spec: ProviderSpec, transport: Transport, env: dict[str, str] | None = None) -> None:
        self.spec = spec
        self._transport = transport
        self._model = _require_model(spec)
        self._key = _read_key(spec, dict(os.environ) if env is None else env)

    def complete(self, image_b64, mime, instructions, previous=None, repair_note=None):
        user_content: list[dict[str, Any]] = [
            {"type": "image", "source": {"type": "base64", "media_type": mime, "data": image_b64}},
            {"type": "text", "text": "Identify the food items in this photo and return the JSON."},
        ]
        messages: list[dict[str, Any]] = [{"role": "user", "content": user_content}]
        if previous is not None and repair_note is not None:
            messages.append({"role": "assistant", "content": previous})
            messages.append({"role": "user", "content": repair_note})
        payload = {
            "model": self._model,
            "max_tokens": MAX_OUTPUT_TOKENS,
            "system": instructions,
            "messages": messages,
        }
        headers = {
            "x-api-key": self._key,
            "anthropic-version": ANTHROPIC_API_VERSION,
            "content-type": "application/json",
        }
        body = self._transport.post_json(ANTHROPIC_URL, headers, payload)
        text = "".join(b.get("text", "") for b in body.get("content", []) if b.get("type") == "text")
        usage = body.get("usage") or {}
        return text, Usage(usage.get("input_tokens"), usage.get("output_tokens"))


class GeminiAdapter:
    def __init__(self, spec: ProviderSpec, transport: Transport, env: dict[str, str] | None = None) -> None:
        self.spec = spec
        self._transport = transport
        self._model = _require_model(spec)
        self._key = _read_key(spec, dict(os.environ) if env is None else env)

    def complete(self, image_b64, mime, instructions, previous=None, repair_note=None):
        contents: list[dict[str, Any]] = [
            {
                "role": "user",
                "parts": [
                    {"inline_data": {"mime_type": mime, "data": image_b64}},
                    {"text": f"{instructions}\n\nIdentify the food items in this photo and return the JSON."},
                ],
            }
        ]
        if previous is not None and repair_note is not None:
            contents.append({"role": "model", "parts": [{"text": previous}]})
            contents.append({"role": "user", "parts": [{"text": repair_note}]})
        payload = {
            "contents": contents,
            "generationConfig": {
                "responseMimeType": "application/json",
                "maxOutputTokens": MAX_OUTPUT_TOKENS,
            },
        }
        headers = {"x-goog-api-key": self._key, "content-type": "application/json"}
        url = GEMINI_URL_TEMPLATE.format(model=self._model)
        body = self._transport.post_json(url, headers, payload)
        candidates = body.get("candidates") or []
        if not candidates:
            raise TransportError("gemini returned no candidates")
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts)
        meta = body.get("usageMetadata") or {}
        return text, Usage(meta.get("promptTokenCount"), meta.get("candidatesTokenCount"))


def build_adapter(spec: ProviderSpec, transport: Transport, env: dict[str, str] | None = None) -> VlmAdapter:
    if spec.name == "anthropic":
        return AnthropicAdapter(spec, transport, env)
    if spec.name == "gemini":
        return GeminiAdapter(spec, transport, env)
    raise ConfigError(f"unknown provider: {spec.name}")
