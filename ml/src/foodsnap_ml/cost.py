"""Cost from token usage and a price table. A missing price gives None ("unknown"), never zero."""

from dataclasses import dataclass
from pathlib import Path

import yaml

from .adapters import Usage
from .errors import ConfigError
from .paths import CONFIG_DIR


@dataclass(frozen=True)
class PriceEntry:
    provider: str
    model: str
    input_usd_per_mtok: float
    output_usd_per_mtok: float
    source: str
    retrieved_on: str


def load_prices(path: Path = CONFIG_DIR / "prices.yaml") -> dict[tuple[str, str], PriceEntry]:
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    table: dict[tuple[str, str], PriceEntry] = {}
    for row in data.get("prices", []):
        if row.get("input_usd_per_mtok") is None or row.get("output_usd_per_mtok") is None:
            continue  # unpriced entries are simply unknown
        if not row.get("source") or not row.get("retrieved_on"):
            raise ConfigError(f"price for {row.get('provider')} needs a source and retrieved_on date")
        entry = PriceEntry(
            provider=row["provider"],
            model=row["model"],
            input_usd_per_mtok=float(row["input_usd_per_mtok"]),
            output_usd_per_mtok=float(row["output_usd_per_mtok"]),
            source=row["source"],
            retrieved_on=str(row["retrieved_on"]),
        )
        table[(entry.provider, entry.model)] = entry
    return table


def cost_usd(entry: PriceEntry | None, usage: Usage) -> float | None:
    if entry is None or usage.input_tokens is None or usage.output_tokens is None:
        return None
    return (usage.input_tokens * entry.input_usd_per_mtok + usage.output_tokens * entry.output_usd_per_mtok) / 1_000_000
