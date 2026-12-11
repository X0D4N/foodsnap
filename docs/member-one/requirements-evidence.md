# Member One and Member Two: requirements-to-evidence checklist

Scope change (2026-12-07): the product is a responsive web app, not an installable PWA. Work is limited to
Member One (frontend, UX, DevOps) and Member Two (VLM pipeline, evaluation, experiment tracking).
Members Three and Four are not built here.

Status key: **Verified** = run here, result recorded. **Built** = implemented, not run in this environment.
**Not run** = could have been run but was not. **External** = needs an owner, a teammate's service or a permission.

## Member One (frontend, UX, DevOps)

| # | Responsibility | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| 1 | Web app: capture, upload, async job UX | `web/src/components/capture-form.tsx`, `job-view.tsx`, `lib/polling.ts` | Playwright: upload, preview, one submit, polling, transient retry, failed, uncertain, 429 | Verified (mock) |
| 2 | Results, overlays, uncertainty | `meal-result.tsx`, `photo-overlay.tsx`, `lib/overlay.ts`, `lib/format.ts` | Unit tests; E2E no-mask and no-interval states; screenshots | Verified (mock) |
| 3 | Correction flow and manual search | `item-correction-dialog.tsx` | E2E: gram correction, failed save, stale search, Escape and focus return | Verified (mock) |
| 4 | Allergy, diet and consent profile | `profile-form.tsx` | E2E: persistence, consent off by default, save failure keeps draft | Verified (mock) |
| 5 | History and daily totals | `history-view.tsx` | E2E: empty, pagination, date boundary | Verified (mock) |
| 6 | Delete my data, honest completion | `delete-data-panel.tsx` | E2E: cancelled, failed, pending never shown as complete, completed | Verified (mock) |
| 7 | Auth (Supabase magic link) | `lib/auth/session.tsx`, `sign-in-form.tsx` | E2E sign-in, sign-out, expired session. Live Supabase not run | Built (live not run) |
| 8 | Safety states never green | `lib/safety.ts`, `meal-result.tsx` | Unit tests per tone; E2E warning, unknown, disclaimer | Verified (mock) |
| 9 | Typed API boundary, mock/live parity | `lib/contract/schema.ts`, `lib/api/*` | Contract test: all mock scenarios satisfy the schemas. Live backend not available | Verified (mock). Live: **External** |
| 10 | Mock scenarios | `lib/fixtures/*`, `lib/api/mock.ts` | 23 scenarios selectable in the demo banner | Verified |
| 11 | Responsive layout, no horizontal scroll, accessibility automation | `globals.css`, components, `e2e/responsive.spec.ts` | Playwright on Pixel 5 and 1280 desktop; axe (WCAG 2.2 AA tags) no serious or critical findings | Verified (automation only) |
| 12 | Web build, lint, types, tests | `web/` | lint, typecheck, prettier, vitest (58), build:mock, Playwright (39 pass, 2 skipped) | Verified |
| 13 | Container image (web) | `web/Dockerfile` | `docker build` (mock mode) passes in CI on ubuntu-latest, 2026-12-11, run 48712047306 | Verified (CI) |
| 14 | Compose, mock and live profiles | `docker-compose.yml`, `.env.live.example` | YAML parses. Not started. Live profile needs the backend image | **Not run**; live **External** |
| 15 | GitHub Actions: web checks, ml checks, gate, gated staging | `.github/workflows/member-one-web.yml` | Runs on pushes that touch `web/`, the compose file or this workflow, nightly at 03:17 UTC, and by hand. Web checks (lint, types, prettier, vitest, build), ml checks, Playwright and the container build all pass, 2026-12-11, run 48712047306. The evaluation gate stays skipped without a labelled PR and the staging deploy without the staging secrets | Verified (CI). Gate and deploy **External** |
| 16 | Branch protection on main | none in repo | Repository owner action | **External** |
| 17 | Sentry and structured logging | none | Not integrated | **Not done** |
| 18 | Performance measurements | none | Not measured | **Not done** |
| 19 | Staging and production deployment | gated CI job | No Vercel project or secrets | **External** |

PWA: removed on 2026-12-07. Nothing registers a service worker; the registration component and the worker file it pointed at were removed on 2026-12-11. `web/public/manifest.webmanifest` and the `/offline` route remain but are not linked from the app shell. Icons remain as the favicon.

## Member Two (VLM pipeline, evaluation, experiment tracking)

| # | Responsibility | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| M2-1 | VLM adapter with two providers, one interface | `ml/src/foodsnap_ml/adapters.py`, `transport.py` | Request shape and key-in-header tests for Anthropic and Gemini, using a fake transport | Built (no live call) |
| M2-2 | Gemini model ID | `ml/config/providers.yaml` | Left **null** on purpose: an unverified model ID is not guessed | **External** (owner to set) |
| M2-3 | Versioned prompt and JSON schema | `ml/prompts/identify/v1.md`, `ml/schemas/identify-v1.json` | Schema tests: valid, negative grams, missing and extra fields, non-JSON | Verified |
| M2-4 | Validation with one repair retry, then fallback | `pipeline.py`, `schema_check.py` | Tests: repair success, two failures to fallback, all fail is `failed` | Verified |
| M2-5 | Cache keyed on image, provider, model, prompt and schema | `cache.py`, `pipeline.py` | Tests: hit with no call, prompt-version miss, failures not cached | Verified |
| M2-6 | Cost and latency from usage | `cost.py`, `config/prices.yaml` | Prices left null: cost reported as unknown. Test: priced entry computes cost; unsourced price rejected | Verified (prices **External**) |
| M2-7 | Evaluation metrics (grams, ingredients, schema) | `metrics.py` | Unit tests for matching, MAE, recall and precision, and empty evaluation | Verified |
| M2-8 | kcal, interval coverage, allergen recall | `metrics.py` (reported as not computed) | Needs Member 4 (nutrition, allergen table) and Member 3 (intervals) | **External** |
| M2-9 | Baseline and ablation table | `harness.py`, `ablation.py` | Ablation renders row 2 as measured only with results; others "not run" with reason | Verified (no results yet) |
| M2-10 | Evaluation gate: pass, fail, blocked | `gate.py`, `config/thresholds.yaml`, CI `evaluation-gate` job | Tests: blocked on missing input, null thresholds, zero photos; fail on synthetic regression. Thresholds are null | Verified (logic). Real gate **BLOCKED** until baseline |
| M2-11 | MLflow tracking | `tracking.py` (SQLite backend, `ml/mlflow.db` git-ignored) | Smoke run logged a run id | Verified |
| M2-12 | DVC setup | `ml/.dvc/` (`dvc init --no-scm`) | Initialised without git. No remote configured | Built (no remote) |
| M2-13 | Dataset manifest and splits | `ml/data/manifest.yaml`, `manifest.py` | Tests: duplicates, bad split, missing file, sha mismatch, shortfalls | Verified. Data: **0 photos** |
| M2-14 | Data cards (USDA, Nutrition5k, our photos) | `ml/docs/data-cards/*.md` | USDA CC0 checked; Nutrition5k CC BY 4.0 by link, owner confirmation needed | Verified (Nutrition5k **External**) |
| M2-15 | Python lint and tests in CI | `.github/workflows/member-one-web.yml` (ml-checks) | Local: ruff clean, 45 pytest pass. CI not run | Verified locally; CI **Not run** |
| M2-16 | VLM run on dev set (paid) | none | Not run: needs keys, budget and photos | **External** |
| M2-17 | Provider comparison and cost per analysis | none | Not run: needs keys and prices | **External** |

## Commands run and results (this environment)

- `web`: `tsc --noEmit` 0 errors; `eslint .` clean; `prettier --check` clean; `vitest run` 58 pass;
  `npm run build:mock` and `next build` succeed; `playwright test` 39 pass, 2 skipped.
- `ml`: `ruff check src tests` clean; `pytest` 45 pass; CLI `manifest` 0; `gate` exit 2 (BLOCKED);
  `identify` and `eval` exit 2 without keys (blocked, no network call).
