# Member One runbooks

## Local development

Prerequisites: Node 22, npm, Docker Desktop (for Compose). Git is needed for the repository workflow.

```bash
cd web
cp .env.example .env.local      # mock mode is the default
npm ci
npm run dev:mock                # http://localhost:3000, demo banner visible
```

Full checks (what CI runs):

```bash
cd web
npm run lint && npm run typecheck && npm run format:check && npm run test
npm run build:mock && npm run test:e2e
```

Visual evidence: `SCREENSHOT_DIR=../docs/member-one/screenshots npx playwright test e2e/screenshots.spec.ts`

## Compose

```bash
docker compose --profile mock up --build      # web only, mock API, no keys
docker compose --profile live up --build      # needs the backend image (Member Four) and .env.live
docker compose --profile mock down            # stop
docker compose --profile live logs -f web     # logs
```

Destructive reset (deletes local Redis data and the web image): `docker compose down -v --rmi local`.
Confirm with the team first; it does not touch hosted environments.

## Deployment and rollback

- **Staging**: merges to `main` run `staging-deploy` only when the repository variable
  `STAGING_DEPLOY_ENABLED` is `true` and the `staging` environment secrets exist. Then a smoke test requests `/sign-in`.
- **Production**: never automatic. Promote the verified staging deployment by hand in Vercel, after the
  checklist below passes.
- **Rollback (frontend)**: in Vercel, promote the previous production deployment. The previous build
  is compatible with the API version that was live at that time, so record the API image tag with each frontend release.
- **Rollback (API/worker)**: Member Four redeploys the previous immutable image tag on Railway. Database migrations
  are reversible by design, but a destructive migration is never reversed blindly. Take a Supabase backup
  and get owner approval before any migration rollback.
- **Preflight before release**: the frontend and API versions are compatible (contract test green against
  the published OpenAPI), the staging smoke test passed, and the last release's tag is recorded.

## Readiness checks

- `GET /sign-in` returns 200 (frontend liveness used by the container healthcheck).
- API readiness is owned by Member Four. The frontend shows a service error state rather than a fallback success.

## Privacy and caching (frontend)

- The app is a responsive web app. It has no service worker, no install manifest and no offline cache, so nothing is cached in the browser beyond the framework's own assets.
- Per-user browser state uses the `foodsnap.user:` key prefix and is cleared on sign-out and when the
  account changes. Demo scenario keys are dev-only.
- No tokens are stored by the app; the Supabase client keeps its own session in browser storage.
- Logs and console output never include meal data, allergy profiles, tokens or signed URLs. The API
  client logs only the request path on contract failures.
- Analytics: none. No third-party behavioural tracking.

## Observability

- **Implemented**: structured failure classes in the UI (`ApiError` kinds); client-side timing is not yet instrumented.
- **Not yet implemented**: Sentry SDK integration (the `SENTRY_DSN` variable is reserved), source-map upload,
  request correlation IDs, Web Vitals. These are open items in the requirements checklist.
- **Alert wiring (planned)**: error-rate alert on Sentry for web, owner Member One; per-stage latency and cost
  alerts come from backend `pipeline_runs` and belong to Member Four. No SLO targets until measured.

## Owner actions outstanding

- Create the GitHub repository (or confirm the existing one), enable branch protection on `main`:
  require one approving review and these checks: `checks`, `e2e`, `docker`.
- Set the `staging` environment secrets and the `STAGING_DEPLOY_ENABLED` variable once Vercel and Supabase staging exist.
- Confirm the hosting free-tier terms (Railway, Modal, Supabase, Vercel) with dates; record them here.
