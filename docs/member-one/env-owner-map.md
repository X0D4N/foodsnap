# Environment variables: names, owners and where they live

Public (browser) values are compiled into the web bundle. Backend-only values never belong in the
`NEXT_PUBLIC_` namespace. Real values never go in git.

| Variable | Scope | Owner | Where set | Notes |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_MODE` | web (build) | Member One | `.env.example`, CI, Vercel | `mock` or `live`. Build-time |
| `NEXT_PUBLIC_API_BASE_URL` | web (build) | Member One | Vercel env per environment | Public API URL. Must match the API's CORS origins |
| `NEXT_PUBLIC_SUPABASE_URL` | web (build) | Member One (value from Member Four's Supabase setup) | Vercel env per environment | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web (build) | Member One | Vercel env per environment | Public anon key only. Never the service-role key |
| `NEXT_PUBLIC_JOB_WAIT_LIMIT_MS` | web (build) | Member One | Build arg, default 180000 | Client wait limit before status is "uncertain" |
| Supabase service-role key | backend only | Member Four | Railway secret | Never in web, CI logs or the repo |
| `DATABASE_URL` | backend only | Member Four | Railway secret | |
| `REDIS_URL` | api, worker | Member Four | Compose / Railway | Compose sets `redis://redis:6379/0` |
| `ANTHROPIC_API_KEY` | ml/ (eval, identify) | Member Two | local env or CI secret | Paid. Read only from the environment. Never in config files |
| `GEMINI_API_KEY` | ml/ (eval, identify) | Member Two | local env or CI secret | Paid. Only used once `gemini.model` is set |
| Modal GPU endpoint and token | worker | Member Three | Railway secret | Optional. No GPU means no-mask fallback |
| `SENTRY_DSN` (web, public) | web | Member One | Vercel env | Optional. Empty disables Sentry (not yet integrated, see runbooks) |
| `SENTRY_AUTH_TOKEN` (source maps) | CI | Member One | GitHub Actions secret | Not yet used |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | CI (staging job) | Member One | GitHub `staging` environment secrets | Deploy only when `STAGING_DEPLOY_ENABLED=true` |

## Environment separation

| Environment | Frontend | API / worker / Redis | Database and auth | GPU |
| --- | --- | --- | --- | --- |
| Local (mock) | `docker compose --profile mock` | not started | none | none |
| Local (live) | Compose `web` | Compose services | local Supabase CLI (not automated here) | optional |
| Staging | Vercel (preview from `main`) | Railway staging | separate Supabase project | Modal (staging app) |
| Production | Vercel production | Railway production | production Supabase project | Modal (production app) |

Staging must never point at production Supabase or production API origins. The staging CORS list and auth
redirect URLs are owned by Member Four and checked in the staging smoke test.
