# Data card: Nutrition5k

| Field | Value |
| --- | --- |
| Owner | Google Research (repository: https://github.com/google-research-datasets/nutrition5k) |
| Used for | Training, calibration and the sealed test of the correction model (Member 3). Member 2 uses it only for the cached VLM run, if at all. |
| Tier | 2 |
| Licence | The README states: "We release all Nutrition5k data under the Creative Commons V4.0 license." The licence link in that sentence goes to **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0). Fetched 2026-12-07. |
| Licence check status | **Needs owner confirmation before any public repo or deployment.** The repo has no LICENSE file in its root. The dataset bucket page was not read. The repo is marked archived by its owner (19 Apr 2026), so it is read-only. |
| Attribution | Required under CC BY 4.0 if the data is redistributed. Raw data is not redistributed here. |
| Downloaded in this repo | No. Raw data stays out of git. |
| Known gaps | Overhead, cafeteria-style photos. Domain gap against our phone photos is a reported limitation. |
| Sealed test | Never used in routine CI or UI tests. Used once for the final report (Gate C). |
