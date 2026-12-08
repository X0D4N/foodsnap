"""Command line for Member 2. Every paid call needs the provider's key in the environment."""

import argparse
import json
import sys
from pathlib import Path

from .ablation import ablation_markdown
from .errors import ConfigError
from .harness import run_split
from .manifest import coverage_report, load_manifest
from .paths import ML_ROOT, RESULTS_DIR
from .runtime import build_identifier


def _manifest_paths() -> tuple[Path, Path]:
    return ML_ROOT / "data" / "manifest.yaml", ML_ROOT / "data" / "raw"


def cmd_manifest(_: argparse.Namespace) -> int:
    manifest_path, raw_root = _manifest_paths()
    manifest = load_manifest(manifest_path, raw_root)
    print(json.dumps({"coverage": coverage_report(manifest), "problems": manifest.problems}, indent=2))
    return 0 if not manifest.problems else 1


def cmd_identify(args: argparse.Namespace) -> int:
    identifier = build_identifier()
    outcome = identifier.identify(args.image.read_bytes())
    print(json.dumps(outcome.to_dict(), indent=2, sort_keys=True))
    return 0 if outcome.status == "ok" else 1


def cmd_eval(args: argparse.Namespace) -> int:
    manifest_path, raw_root = _manifest_paths()
    manifest = load_manifest(manifest_path, raw_root)
    identifier = build_identifier()
    result = run_split(identifier, manifest, args.split, args.run_name, RESULTS_DIR)
    print(json.dumps(result["metrics"], indent=2))
    if args.mlflow:
        from .tracking import log_run

        print("mlflow run:", log_run(result))
    return 0


def cmd_ablation(args: argparse.Namespace) -> int:
    result = json.loads(args.results.read_text(encoding="utf-8")) if args.results and args.results.is_file() else None
    print(ablation_markdown(result))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="foodsnap-ml")
    sub = parser.add_subparsers(required=True)
    sub.add_parser("manifest", help="validate the photo manifest and report target shortfalls").set_defaults(
        func=cmd_manifest
    )
    p = sub.add_parser("identify", help="identify one image (paid call)")
    p.add_argument("image", type=Path)
    p.set_defaults(func=cmd_identify)
    p = sub.add_parser("eval", help="run a split and write results (paid calls unless cached)")
    p.add_argument("--split", choices=["dev", "external"], default="dev")
    p.add_argument("--run-name", default="latest")
    p.add_argument("--mlflow", action="store_true")
    p.set_defaults(func=cmd_eval)
    p = sub.add_parser("ablation", help="print the ablation table")
    p.add_argument("--results", type=Path, default=RESULTS_DIR / "latest.json")
    p.set_defaults(func=cmd_ablation)
    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except ConfigError as exc:
        print(f"blocked: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
