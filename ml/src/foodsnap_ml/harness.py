"""Runs the identification pipeline over one split and writes a results file. Uses the cache, so a
re-run after a metric change costs nothing. Results contain no photo bytes."""

import json
import platform
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .manifest import Manifest
from .metrics import grams_errors, ingredient_precision_recall, meal_total_error, summarise
from .pipeline import Identifier


def run_split(
    identifier: Identifier, manifest: Manifest, split: str, run_name: str, results_dir: Path
) -> dict[str, Any]:
    per_photo: list[dict[str, Any]] = []
    missing: list[str] = []
    for dish in manifest.in_split(split):
        for photo in dish.photos:
            if not photo.path.is_file():
                missing.append(f"{dish.dish_id}/{photo.file}")
                continue
            outcome = identifier.identify(photo.path.read_bytes())
            first_ok = bool(outcome.attempts) and outcome.attempts[0].ok
            if outcome.status == "ok":
                errors = grams_errors(outcome.items, dish.items)
                tp, pred_n, gold_n = ingredient_precision_recall(outcome.items, [{"ingredients": dish.ingredients}])
                total_err = meal_total_error(outcome.items, dish.items)
            else:
                errors = [float(i["grams"]) for i in dish.items]  # nothing predicted: all weight missed
                tp, pred_n, gold_n = 0, 0, len(dish.ingredients)
                total_err = None
            per_photo.append(
                {
                    "dish_id": dish.dish_id,
                    "file": photo.file,
                    "status": outcome.status,
                    "cache_hit": outcome.cache_hit,
                    "provider": outcome.provider,
                    "model": outcome.model,
                    "grams_errors": errors,
                    "meal_total_error": total_err,
                    "ingredient_tp": tp,
                    "ingredient_pred": pred_n,
                    "ingredient_gold": gold_n,
                    "first_attempt_ok": first_ok,
                    "total_cost_usd": outcome.total_cost_usd,
                    "attempts": [vars(a) for a in outcome.attempts],
                    "error": outcome.error,
                }
            )
    metrics = summarise(per_photo)
    costs = [p["total_cost_usd"] for p in per_photo]
    result = {
        "run_name": run_name,
        "split": split,
        "created_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        "platform": platform.platform(),
        "prompt_version": identifier_prompt_version(identifier),
        "schema_version": identifier._schema_version,
        "photos_missing_locally": missing,
        "metrics": metrics,
        "cost_usd_total": None if any(c is None for c in costs) or not costs else round(sum(costs), 8),
        "per_photo": per_photo,
    }
    results_dir.mkdir(parents=True, exist_ok=True)
    (results_dir / f"{run_name}.json").write_text(json.dumps(result, indent=2, sort_keys=True), encoding="utf-8")
    return result


def identifier_prompt_version(identifier: Identifier) -> str:
    return identifier._prompt_version
