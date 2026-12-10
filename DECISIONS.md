# Decisions — one line each: choice — reason

- Same stack and deploy as eneba-market (Vite/React/TS + Laravel + Neon, Vercel + Render) — already proven on this machine and free tiers; nothing new to learn before the interesting part.
- TanStack Query — caching, loading/error states, and `onMutate` snapshots for optimistic drag-and-drop with rollback.
- dnd-kit — maintained, accessible (keyboard drag built in), and `@dnd-kit/sortable` covers lists + moving between lists.
- Sanctum bearer tokens — Laravel's built-in API auth; tokens avoid cross-domain cookie issues between Vercel and Render.
- Postgres on Neon — free tier that doesn't expire (Render's free Postgres is deleted after 30 days).
- Neon branches: `production` (Render), `dev` (local), `test` (backend tests) — local `migrate:fresh` and tests can never wipe live data.
- Vercel `/api` rewrite + Vite dev proxy — the browser always calls same-origin `/api`, so no CORS setup and no backend URL in frontend code.
- Render (Docker) for the backend — free PHP hosting; Docker pins the PHP version. Cold starts of ~30–60 s after idle are accepted (the hello-world page says so).
- Gap-based integer positions (1000, 2000, …; midpoint on move; rebalance when no gap) — one UPDATE per move instead of renumbering the whole column. Server computes positions from `before_id`/`after_id`.
- Backend `vendor` + `composer.lock` copied from eneba-market, skeleton cloned from the local Composer cache — Avast blocks Composer downloads; same locked versions, zero network.
- CI tests on a Postgres container, `--fail-on-skipped` — tests skip locally without `.env.testing`; in CI a skip must fail, not pass silently.
- No `db:seed` in the Docker start command yet — there's no seeder until step 2 (demo user).
- Neon Postgres 18 (Frankfurt) and CI on `postgres:18` — Neon's default for new projects; CI runs the same major version so tests match production.
- GitHub repo private for now — making it public is a one-click choice for the CV later.
- Git over SSH with one account-level key (moved from eneba-market's deploy key) — a deploy key only works for one repo; HTTPS push failed on Avast's certificate + a stale saved password.
- Render URL is `kanban-api-mwub.onrender.com` (the plain name was taken) — `frontend/vercel.json` must match it.
