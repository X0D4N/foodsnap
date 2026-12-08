"""File cache for identification results. The key covers everything that can change an answer."""

import hashlib
import json
import os
from pathlib import Path
from typing import Any


def cache_key(image_sha256: str, provider: str, model: str | None, prompt_version: str, schema_version: str) -> str:
    material = json.dumps(
        {
            "image": image_sha256,
            "provider": provider,
            "model": model,
            "prompt": prompt_version,
            "schema": schema_version,
        },
        sort_keys=True,
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


class ResultCache:
    def __init__(self, root: Path) -> None:
        self._root = root

    def _path(self, key: str) -> Path:
        return self._root / f"{key}.json"

    def get(self, key: str) -> dict[str, Any] | None:
        path = self._path(key)
        if not path.is_file():
            return None
        return json.loads(path.read_text(encoding="utf-8"))

    def put(self, key: str, value: dict[str, Any]) -> None:
        self._root.mkdir(parents=True, exist_ok=True)
        tmp = self._path(key).with_suffix(".tmp")
        tmp.write_text(json.dumps(value, sort_keys=True), encoding="utf-8")
        os.replace(tmp, self._path(key))  # atomic on the same filesystem
