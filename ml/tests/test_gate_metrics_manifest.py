import yaml

from foodsnap_ml.ablation import ablation_markdown
from foodsnap_ml.gate import BLOCKED, FAIL, PASS, evaluate_gate
from foodsnap_ml.manifest import coverage_report, load_manifest
from foodsnap_ml.metrics import grams_errors, ingredient_precision_recall, match_items, summarise

GOOD = {"metrics": {"photos_evaluated": 10, "grams_mae_per_item": 20.0, "schema_pass_rate_final": 0.99}}
BASE = {"metrics": {"grams_mae_per_item": 20.0}}
THR = {"grams_mae_max_increase_ratio": 0.05, "schema_pass_rate_min": 0.98}


def test_gate_blocks_without_results():
    assert evaluate_gate(None, BASE, THR)[0] == BLOCKED


def test_gate_never_passes_an_empty_evaluation():
    empty = {"metrics": {"photos_evaluated": 0}}
    assert evaluate_gate(empty, BASE, THR)[0] == BLOCKED


def test_gate_blocks_without_baseline():
    assert evaluate_gate(GOOD, None, THR)[0] == BLOCKED


def test_gate_blocks_while_thresholds_are_null():
    nulls = {"grams_mae_max_increase_ratio": None, "schema_pass_rate_min": None}
    code, msgs = evaluate_gate(GOOD, BASE, nulls)
    assert code == BLOCKED and "thresholds not set" in msgs[0]


def test_gate_passes_within_threshold():
    assert evaluate_gate(GOOD, BASE, THR)[0] == PASS


def test_gate_fails_on_synthetic_grams_regression():
    worse = {
        "metrics": {
            "photos_evaluated": 10,
            "grams_mae_per_item": 30.0,
            "schema_pass_rate_final": 0.99,
        }
    }
    code, msgs = evaluate_gate(worse, BASE, THR)
    assert code == FAIL and "exceeds limit" in msgs[0]


def test_gate_fails_when_schema_pass_rate_drops():
    worse = {
        "metrics": {
            "photos_evaluated": 10,
            "grams_mae_per_item": 20.0,
            "schema_pass_rate_final": 0.8,
        }
    }
    assert evaluate_gate(worse, BASE, THR)[0] == FAIL


def test_gate_cli_exit_code_blocked_when_results_missing(tmp_path, monkeypatch):
    from foodsnap_ml.gate import main

    code = main(
        [
            "--results",
            str(tmp_path / "none.json"),
            "--baseline",
            str(tmp_path / "b.json"),
            "--thresholds",
            str(tmp_path / "t.yaml"),
        ]
    )
    assert code == BLOCKED


def test_match_items_exact_then_token_overlap():
    pairs = match_items(["Basmati rice, cooked", "dal"], ["basmati rice cooked", "yellow dal"])
    assert (0, 0) in pairs
    assert (None, 1) not in pairs  # "dal" vs "yellow dal" has Jaccard 0.5


def test_unmatched_gold_item_counts_its_full_weight_as_error():
    errs = grams_errors([], [{"name": "rice", "grams": 180}])
    assert errs == [180.0]


def test_grams_error_for_matched_item():
    errs = grams_errors([{"name": "rice", "estimated_grams": 150}], [{"name": "rice", "grams": 180}])
    assert errs == [30.0]


def test_ingredient_precision_recall_counts():
    pred = [
        {
            "visible_ingredients": ["rice", "dal"],
            "hidden_ingredients": [{"name": "ghee", "confidence": "low"}],
        }
    ]
    gold = [{"ingredients": ["rice", "ghee", "cumin"]}]
    assert ingredient_precision_recall(pred, gold) == (2, 3, 3)


def test_summary_reports_none_for_uncomputed_metrics_not_zero():
    s = summarise([])
    assert s["photos_evaluated"] == 0 and s["grams_mae_per_item"] is None and s["allergen_recall"] is None
    assert s["kcal_mae"] is None


def test_ablation_marks_only_row_2_measured_and_others_not_run():
    result = {
        "split": "dev",
        "metrics": {"photos_evaluated": 5, "grams_mae_per_item": 12.5, "kcal_mae_note": "x"},
    }
    md = ablation_markdown(result)
    rows = [
        line
        for line in md.splitlines()
        if line.startswith("| ") and not line.startswith("| Row") and not line.startswith("| ---")
    ]
    assert len(rows) == 5
    assert "measured" in rows[1] and rows[0].count("not run") == 1 and rows[4].count("not run") == 1
    assert "not run" in ablation_markdown(None)


def write_manifest(tmp_path, dishes):
    p = tmp_path / "manifest.yaml"
    p.write_text(yaml.safe_dump({"dishes": dishes}))
    return p


def test_missing_photo_is_reported_not_ignored(tmp_path):
    raw = tmp_path / "raw"
    raw.mkdir()
    p = write_manifest(tmp_path, [{"dish_id": "d1", "split": "dev", "photos": [{"file": "d1/a.jpg"}]}])
    m = load_manifest(p, raw)
    assert any("missing locally" in x for x in m.problems)


def test_sha_mismatch_is_reported(tmp_path):
    raw = tmp_path / "raw"
    (raw / "d1").mkdir(parents=True)
    (raw / "d1" / "a.jpg").write_bytes(b"photo")
    p = write_manifest(
        tmp_path,
        [{"dish_id": "d1", "split": "dev", "photos": [{"file": "d1/a.jpg", "sha256": "0" * 64}]}],
    )
    assert any("sha256 mismatch" in x for x in load_manifest(p, raw).problems)


def test_duplicate_dish_and_bad_split_reported(tmp_path):
    p = write_manifest(tmp_path, [{"dish_id": "d1", "split": "dev"}, {"dish_id": "d1", "split": "train"}])
    m = load_manifest(p, tmp_path)
    assert any("duplicate" in x for x in m.problems) and any("split must be" in x for x in m.problems)


def test_coverage_reports_shortfalls_against_brief_targets(tmp_path):
    p = write_manifest(tmp_path, [{"dish_id": "d1", "split": "dev", "photos": []}])
    cov = coverage_report(load_manifest(p, tmp_path))
    assert cov["dev_target"] == 40 and cov["external_target"] == 60
    assert "dev photos below target" in cov["shortfalls"]


def test_shipped_manifest_is_empty_and_thresholds_are_null():
    from foodsnap_ml.paths import CONFIG_DIR, ML_ROOT

    thr = yaml.safe_load((CONFIG_DIR / "thresholds.yaml").read_text())
    assert thr["grams_mae_max_increase_ratio"] is None and thr["schema_pass_rate_min"] is None
    m = load_manifest(ML_ROOT / "data" / "manifest.yaml", ML_ROOT / "data" / "raw")
    assert m.dishes == []
