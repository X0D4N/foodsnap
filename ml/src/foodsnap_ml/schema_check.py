"""Validates a model response against the versioned JSON schema file for its schema version."""

import json
from functools import lru_cache

import jsonschema

from .paths import SCHEMAS_DIR


@lru_cache(maxsize=8)
def load_schema(schema_version: str) -> dict:
    path = SCHEMAS_DIR / f"{schema_version}.json"
    if not path.is_file():
        raise FileNotFoundError(f"schema file not found: {path.name}")
    return json.loads(path.read_text(encoding="utf-8"))


def validate_json_text(text: str, schema_version: str) -> tuple[dict | None, list[str]]:
    """Return (parsed_object, errors). parsed_object is None when errors is non-empty."""
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        return None, [f"response is not valid JSON (line {exc.lineno})"]
    validator = jsonschema.Draft202012Validator(load_schema(schema_version))
    errors = sorted(validator.iter_errors(data), key=lambda e: list(e.path))
    if errors:
        messages = [f"{'/'.join(str(p) for p in e.path) or '<root>'}: {e.message}" for e in errors[:10]]
        return None, messages
    return data, []
