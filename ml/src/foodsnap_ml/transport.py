"""HTTP transport. Tests inject a fake; nothing in the test suite touches the network."""

from typing import Any, Protocol

import httpx

from .errors import TransportError


class Transport(Protocol):
    def post_json(self, url: str, headers: dict[str, str], payload: dict[str, Any]) -> dict[str, Any]: ...


class HttpxTransport:
    def __init__(self, timeout_s: float) -> None:
        self._client = httpx.Client(timeout=timeout_s)

    def post_json(self, url: str, headers: dict[str, str], payload: dict[str, Any]) -> dict[str, Any]:
        # Errors carry a status code or an exception class name only: never the URL query, headers or body.
        try:
            response = self._client.post(url, headers=headers, json=payload)
        except httpx.HTTPError as exc:
            raise TransportError(f"network error: {type(exc).__name__}") from None
        if response.status_code >= 400:
            raise TransportError(f"provider returned HTTP {response.status_code}")
        try:
            return response.json()
        except ValueError:
            raise TransportError("provider response was not JSON") from None
