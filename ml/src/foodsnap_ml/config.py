"""Loads and validates the YAML configuration files. Keys are read from the environment, never from files."""

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from .adapters import ProviderSpec
from .errors import ConfigError
from .paths import CONFIG_DIR, PROMPTS_DIR


@dataclass(frozen=True)
class RunConfig:
    prompt_version: str
    schema_version: str
    providers: list[ProviderSpec]
    prompt_text: str


def _load_yaml(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise ConfigError(f"missing configuration file: {path.name}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ConfigError(f"{path.name} must contain a mapping")
    return data


def load_run_config(path: Path = CONFIG_DIR / "providers.yaml") -> RunConfig:
    data = _load_yaml(path)
    prompt_version = data.get("prompt_version")
    schema_version = data.get("schema_version")
    if not prompt_version or not schema_version:
        raise ConfigError("providers.yaml must set prompt_version and schema_version")
    prompt_path = PROMPTS_DIR / "identify" / f"{prompt_version.removeprefix('identify-')}.md"
    if not prompt_path.is_file():
        raise ConfigError(f"prompt file not found for {prompt_version}")
    providers = [
        ProviderSpec(
            name=str(p["name"]),
            model=p.get("model"),
            api_key_env=str(p["api_key_env"]),
            timeout_s=float(p.get("timeout_s", 60)),
        )
        for p in data.get("providers", [])
    ]
    if not providers:
        raise ConfigError("at least one provider must be configured")
    return RunConfig(
        prompt_version=prompt_version,
        schema_version=schema_version,
        providers=providers,
        prompt_text=prompt_path.read_text(encoding="utf-8"),
    )
