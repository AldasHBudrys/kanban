# Kanban — CLAUDE.md

Read `PLAN.md` first: scope, stack, data model, API, steps, rules for working with the user, and the status checklist (keep it updated there).
Also log decisions in `DECISIONS.md` and park side issues in `WANT_TO_FIX.md`.

## Commands
Live: https://kanban-puce-xi.vercel.app · API https://kanban-api-mwub.onrender.com (Render free tier sleeps; first request ~1 min).
Demo: "Use demo account" calls `POST /api/demo`, which creates a throwaway account (`App\Support\Demo`, deleted after 24 h).
Dev servers: `.claude/launch.json` has `backend` (:8000) and `frontend` (:5173, proxies `/api` → :8000).
PHP in Git Bash: `~/.config/herd/bin/php85/php.exe` (Herd's `php.bat` isn't picked up as `php`).

Backend (`cd backend`):
- `php artisan migrate` / `php artisan migrate:fresh --seed`
- `php artisan test` (uses the Neon `test` branch via `.env.testing`; every test skips if its DB_URL is empty, so tests can never wipe `dev`)

Frontend (`cd frontend`):
- `npm run dev` · `npm run build` (includes `tsc -b`) · `npm test` (Vitest) · `npm run lint` (oxlint)

CI (`.github/workflows/ci.yml`): backend tests on a throwaway Postgres container (`--fail-on-skipped`) + frontend lint/test/build on every push.

## Installing dependencies on this machine (Avast)
Avast intercepts HTTPS and locks downloaded zips. Step 1 avoided Composer downloads entirely: `backend/vendor` + `composer.lock` were copied
from eneba-market (identical packages). A new Composer package needs `COMPOSER_CAFILE`/`GIT_SSL_CAINFO` pointing at a bundle of Herd's cacert + Avast's root,
and `--prefer-source` (git clones come from the warm cache in `%LOCALAPPDATA%\Composer\vcs`). npm works normally.
