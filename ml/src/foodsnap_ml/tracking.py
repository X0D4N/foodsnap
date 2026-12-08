"""MLflow tracking on a local SQLite backend (mlflow.db and mlruns/ are git-ignored). No model registry.

MLflow 3 marks the filesystem store as maintenance-only, so SQLite is the default here.
"""

from pathlib import Path
from typing import Any

from .paths import ML_ROOT


def log_run(result: dict[str, Any], experiment: str = "identify", db: Path | None = None) -> str:
    import mlflow  # imported lazily: slow, and unnecessary for the test suite

    database = db or ML_ROOT / "mlflow.db"
    mlflow.set_tracking_uri(f"sqlite:///{database.as_posix()}")
    mlflow.set_experiment(experiment)
    with mlflow.start_run(run_name=result["run_name"]) as run:
        mlflow.log_params(
            {
                "split": result["split"],
                "prompt_version": result["prompt_version"],
                "schema_version": result["schema_version"],
            }
        )
        numeric = {
            k: v for k, v in result["metrics"].items() if isinstance(v, (int, float)) and not isinstance(v, bool)
        }
        mlflow.log_metrics(numeric)
        if result.get("cost_usd_total") is not None:
            mlflow.log_metric("cost_usd_total", result["cost_usd_total"])
        return run.info.run_id
