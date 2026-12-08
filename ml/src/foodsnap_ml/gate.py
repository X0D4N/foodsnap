"""Evaluation gate. Three outcomes: pass (0), fail (1) and blocked (2).

Blocked is the honest answer whenever a comparison cannot be made: no results, zero photos evaluated,
no baseline, or a threshold still null. An empty or skipped evaluation never passes.
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import yaml

from .paths import CONFIG_DIR, RESULTS_DIR

PASS, FAIL, BLOCKED = 0, 1, 2


def evaluate_gate(
    results: dict[str, Any] | None, baseline: dict[str, Any] | None, thresholds: dict[str, Any]
) -> tuple[int, list[str]]:
    if results is None:
        return BLOCKED, ["no results file: run the evaluation first"]
    metrics = results.get("metrics") or {}
    if not metrics.get("photos_evaluated"):
        return BLOCKED, ["0 photos evaluated: an empty evaluation is not a pass"]
    if baseline is None:
        return BLOCKED, ["no baseline file: record the VLM-only baseline first"]
    ratio = thresholds.get("grams_mae_max_increase_ratio")
    schema_min = thresholds.get("schema_pass_rate_min")
    if ratio is None or schema_min is None:
        return BLOCKED, ["thresholds not set in config/thresholds.yaml (null values)"]
    base_grams = (baseline.get("metrics") or {}).get("grams_mae_per_item")
    cur_grams = metrics.get("grams_mae_per_item")
    if base_grams is None or cur_grams is None:
        return BLOCKED, ["grams MAE missing from baseline or results"]
    cur_schema = metrics.get("schema_pass_rate_final")
    if cur_schema is None:
        return BLOCKED, ["schema pass rate missing from results"]

    messages = []
    status = PASS
    limit = base_grams * (1 + float(ratio))
    if cur_grams > limit:
        status = FAIL
        messages.append(f"grams MAE {cur_grams} exceeds limit {round(limit, 3)} (baseline {base_grams} + {ratio:.0%})")
    else:
        messages.append(f"grams MAE {cur_grams} within limit {round(limit, 3)}")
    if cur_schema < float(schema_min):
        status = FAIL
        messages.append(f"schema pass rate {cur_schema} below minimum {schema_min}")
    else:
        messages.append(f"schema pass rate {cur_schema} meets minimum {schema_min}")
    return status, messages


def _load_json(path: Path) -> dict[str, Any] | None:
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="FoodSnap evaluation gate")
    parser.add_argument("--results", type=Path, default=RESULTS_DIR / "latest.json")
    parser.add_argument("--baseline", type=Path, default=RESULTS_DIR / "baseline.json")
    parser.add_argument("--thresholds", type=Path, default=CONFIG_DIR / "thresholds.yaml")
    args = parser.parse_args(argv)
    thresholds = yaml.safe_load(args.thresholds.read_text(encoding="utf-8")) if args.thresholds.is_file() else {}
    code, messages = evaluate_gate(_load_json(args.results), _load_json(args.baseline), thresholds or {})
    label = {PASS: "PASS", FAIL: "FAIL", BLOCKED: "BLOCKED"}[code]
    print(f"gate: {label}")
    for message in messages:
        print(f"  - {message}")
    return code


if __name__ == "__main__":
    sys.exit(main())
