"""Metrics named in the brief. Each function states what it measures and what it cannot yet measure."""

import re
from statistics import mean


def normalize(name: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", name.lower()).split())


def _tokens(name: str) -> set[str]:
    return set(normalize(name).split())


def match_items(predicted: list[str], gold: list[str]) -> list[tuple[int | None, int]]:
    """Greedy matching of gold items to predictions. Exact normalised name first, then token Jaccard >= 0.5.
    Returns (predicted_index or None, gold_index) for every gold item."""
    used: set[int] = set()
    pairs: list[tuple[int | None, int]] = []
    for gi, g in enumerate(gold):
        best, best_score = None, 0.0
        for pi, p in enumerate(predicted):
            if pi in used:
                continue
            if normalize(p) == normalize(g):
                best, best_score = pi, 1.0
                break
            a, b = _tokens(p), _tokens(g)
            score = len(a & b) / len(a | b) if a | b else 0.0
            if score >= 0.5 and score > best_score:
                best, best_score = pi, score
        if best is not None:
            used.add(best)
        pairs.append((best, gi))
    return pairs


def grams_errors(predicted: list[dict], gold: list[dict]) -> list[float]:
    """Absolute gram error per gold item. An unmatched gold item counts its full weight as error (missed)."""
    pairs = match_items([p["name"] for p in predicted], [g["name"] for g in gold])
    errors = []
    for pi, gi in pairs:
        g_grams = float(gold[gi]["grams"])
        if pi is None:
            errors.append(g_grams)
        else:
            errors.append(abs(float(predicted[pi]["estimated_grams"]) - g_grams))
    return errors


def meal_total_error(predicted: list[dict], gold: list[dict]) -> float:
    return abs(sum(float(p["estimated_grams"]) for p in predicted) - sum(float(g["grams"]) for g in gold))


def ingredient_precision_recall(predicted: list[dict], gold: list[dict]) -> tuple[int, int, int]:
    """Returns (true_positive, predicted_count, gold_count) over visible and hidden ingredient names."""
    pred = {
        normalize(n) for p in predicted for n in p["visible_ingredients"] + [h["name"] for h in p["hidden_ingredients"]]
    }
    truth = {normalize(n) for g in gold for n in g.get("ingredients", [])}
    return len(pred & truth), len(pred), len(truth)


def summarise(per_photo: list[dict]) -> dict:
    """Aggregate metrics over evaluated photos. Values are None when there is nothing to average."""
    grams = [e for p in per_photo for e in p["grams_errors"]]
    totals = [p["meal_total_error"] for p in per_photo if p.get("meal_total_error") is not None]
    tp = sum(p["ingredient_tp"] for p in per_photo)
    pred_n = sum(p["ingredient_pred"] for p in per_photo)
    gold_n = sum(p["ingredient_gold"] for p in per_photo)
    passed_first = sum(1 for p in per_photo if p["first_attempt_ok"])
    passed_final = sum(1 for p in per_photo if p["status"] == "ok")
    n = len(per_photo)
    return {
        "photos_evaluated": n,
        "grams_mae_per_item": round(mean(grams), 3) if grams else None,
        "grams_mae_per_meal": round(mean(totals), 3) if totals else None,
        "ingredient_precision": round(tp / pred_n, 4) if pred_n else None,
        "ingredient_recall": round(tp / gold_n, 4) if gold_n else None,
        "schema_pass_rate_first_attempt": round(passed_first / n, 4) if n else None,
        "schema_pass_rate_final": round(passed_final / n, 4) if n else None,
        "kcal_mae": None,
        "kcal_mae_note": "not computed: needs the nutrition database match (Member 4)",
        "interval_coverage": None,
        "interval_coverage_note": "not computed: calibrated intervals come from the correction model (Member 3)",
        "allergen_recall": None,
        "allergen_precision": None,
        "allergen_note": "not computed: needs the allergen table (Member 4) and hand-labelled allergens",
    }
