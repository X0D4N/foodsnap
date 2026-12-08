# Data card: our weighed photo set (dev 40, external 60)

| Field | Value |
| --- | --- |
| Owner | Member 2 owns the manifest. Each member photographs and weighs about 25 meals. |
| Used for | Dev set (40): tuning and the CI evaluation gate. External test set (60, at least 25 regional): domain gap, never tuned on. |
| Licence | Team-owned photos. The team has not yet decided whether they may be published. Until it does, they stay out of any public repo. |
| Personal data | Photos of meals. Check for identifying content before any sharing. Location metadata stripping is an API responsibility (Member 4) and is not done by `ml/`. |
| Status | **0 photos on disk in this repository.** Targets are not met: see `ml/data/manifest.yaml` and `python -m foodsnap_ml manifest`. |
| Protocol | To be agreed by the team (angle, plate, lighting). Not yet written. |
| Storage | `ml/data/raw/` (git-ignored). Hashes recorded in the manifest. |
