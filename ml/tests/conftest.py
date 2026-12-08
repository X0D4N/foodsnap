import json
from typing import Any

import pytest

from foodsnap_ml.adapters import ProviderSpec, Usage

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 64
FAKE_KEYS = {"ANTHROPIC_API_KEY": "test-key-not-real", "GEMINI_API_KEY": "test-key-not-real"}


def valid_items(grams: float = 150.0, name: str = "Grilled chicken breast") -> dict[str, Any]:
    return {
        "items": [
            {
                "name": name,
                "visible_ingredients": ["chicken breast"],
                "hidden_ingredients": [{"name": "olive oil", "confidence": "medium"}],
                "estimated_grams": grams,
                "confidence": "high",
                "bbox": [0.1, 0.2, 0.3, 0.4],
            }
        ]
    }


class FakeAdapter:
    """Adapter test double. Responses are consumed in order; an Exception entry is raised."""

    def __init__(self, name: str, responses: list[Any], model: str = "model-x") -> None:
        self.spec = ProviderSpec(name=name, model=model, api_key_env="TEST_KEY", timeout_s=1)
        self._responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    def complete(self, image_b64, mime, instructions, previous=None, repair_note=None):
        self.calls.append({"previous": previous, "repair_note": repair_note})
        if not self._responses:
            raise AssertionError("adapter called more times than scripted")
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item, Usage(input_tokens=1000, output_tokens=200)


class FakeTransport:
    """Records every request. Never opens a socket."""

    def __init__(self, responses: list[Any]) -> None:
        self._responses = list(responses)
        self.requests: list[dict[str, Any]] = []

    def post_json(self, url, headers, payload):
        self.requests.append({"url": url, "headers": headers, "payload": payload})
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


@pytest.fixture
def cache_dir(tmp_path):
    return tmp_path / "cache"


@pytest.fixture
def prices():
    return {}


def anthropic_body(text: str, in_tok: int = 1000, out_tok: int = 200) -> dict[str, Any]:
    return {
        "content": [{"type": "text", "text": text}],
        "usage": {"input_tokens": in_tok, "output_tokens": out_tok},
    }


def gemini_body(text: str, in_tok: int = 1000, out_tok: int = 200) -> dict[str, Any]:
    return {
        "candidates": [{"content": {"parts": [{"text": text}]}}],
        "usageMetadata": {"promptTokenCount": in_tok, "candidatesTokenCount": out_tok},
    }


def as_text(obj: dict[str, Any]) -> str:
    return json.dumps(obj)
