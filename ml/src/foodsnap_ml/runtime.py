"""Builds the identifier from config. Providers without a model or key are skipped, and the
run fails with ConfigError if none remain, so nothing silently runs with zero providers."""

from pathlib import Path

from .adapters import VlmAdapter, build_adapter
from .cache import ResultCache
from .config import RunConfig, load_run_config
from .cost import load_prices
from .errors import ConfigError
from .paths import CACHE_DIR
from .pipeline import Identifier
from .transport import HttpxTransport, Transport


def build_identifier(
    transport: Transport | None = None,
    env: dict[str, str] | None = None,
    cache_dir: Path = CACHE_DIR,
    config: RunConfig | None = None,
) -> Identifier:
    cfg = config or load_run_config()
    adapters: list[VlmAdapter] = []
    skipped: list[str] = []
    for spec in cfg.providers:
        try:
            adapters.append(build_adapter(spec, transport or HttpxTransport(spec.timeout_s), env))
        except ConfigError as exc:
            skipped.append(str(exc))
    if not adapters:
        raise ConfigError("no provider is ready: " + " | ".join(skipped))
    return Identifier(
        adapters=adapters,
        prompt_text=cfg.prompt_text,
        prompt_version=cfg.prompt_version,
        schema_version=cfg.schema_version,
        cache=ResultCache(cache_dir),
        prices=load_prices(),
    )
