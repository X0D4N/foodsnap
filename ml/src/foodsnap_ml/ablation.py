"""Writes the ablation table from the brief. A row is "measured" only when its inputs exist in a results file.
Rows that need another member's component stay "not run", with the reason."""

from typing import Any

ROWS = [
    (
        1,
        "VLM only, estimating calories directly (plain baseline)",
        "needs direct calorie estimation prompt and kcal scoring (Member 2 prompt + Member 4 nutrition)",
    ),
    (
        2,
        "VLM items and grams, with nutrition from the database",
        "needs the nutrition database match (Member 4) for kcal; grams error is measured here",
    ),
    (3, "Row 2 plus mask-size features", "needs SAM 2 masks (Member 3)"),
    (
        4,
        "Row 3 plus the correction model and calibrated ranges",
        "needs the correction model (Member 3)",
    ),
    (5, "Row 4 plus depth features (experiment)", "needs the depth experiment (Member 3)"),
]


def ablation_markdown(result: dict[str, Any] | None) -> str:
    lines = [
        "| Row | What it adds | Status | Grams MAE per item | Notes |",
        "| --- | --- | --- | --- | --- |",
    ]
    for row, label, reason in ROWS:
        if row == 2 and result and result["metrics"]["photos_evaluated"] > 0:
            m = result["metrics"]
            lines.append(
                f"| {row} | {label} | measured on {result['split']} ({m['photos_evaluated']} photos) | "
                f"{m['grams_mae_per_item']} | kcal not computed: {m['kcal_mae_note']} |"
            )
        else:
            lines.append(f"| {row} | {label} | not run | - | {reason} |")
    return "\n".join(lines) + "\n"
