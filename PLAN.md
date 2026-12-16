# Kanban Board — PLAN.md

Solo portfolio project: a **smooth** kanban board (boards → columns → cards, drag and drop).
Goal: a live demo I can show on my CV and explain fully in an interview. **Scope over polish; the core must feel great.**

## Context for the agent
- I'm a junior developer returning to coding. Explain non-obvious code in 1–2 sentences. I must be able to explain everything in an interview.
- Work one feature at a time: plan → wait for my approval → build → tell me what to test by hand.
- No new dependencies without asking (the ones listed below are approved).
- Log each design decision as one line in `DECISIONS.md` (choice + reason).
- Side issues found mid-feature go into `WANT_TO_FIX.md`, not into the current diff.
- Never commit secrets: `.env` is gitignored, `.env.example` is committed.
- I built a previous project with the same stack (`C:\Users\Aldas\Documents\eneba-market`). Copy its setup (deploy, CI, auth, Windows quirks) instead of reinventing it.

## Stack
- `frontend/`: Vite + React + TypeScript, TanStack Query (server data + optimistic updates), Tailwind, **dnd-kit** (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`).
- `backend/`: Laravel (PHP 8.5), REST under `/api`, Sanctum bearer tokens.
- DB: Postgres on Neon.
- Deploy: Vercel (frontend, rewrites `/api/*` to backend) + Render (backend, Docker) + Neon. Same as eneba-market.
- CI: GitHub Actions — backend tests on a Postgres container, frontend lint/test/build.

### Windows quirks (from eneba-market)
- PHP comes from Laravel Herd (Git Bash: `~/.config/herd/bin/php85/php.exe`).
- Avast deletes Laravel's `server.php`, so `artisan serve` exits → use `php -S localhost:8000 -t backend/public`.
- Composer needs `COMPOSER_CAFILE`/`GIT_SSL_CAINFO` = Herd's cacert + Avast root, and `--prefer-source`.

## Scope in
- Register / login / logout (Sanctum), demo account seeded.
- Boards: list, create, rename, delete (each user sees only their own).
- Columns: create, rename, delete, reorder by drag.
- Cards: create, edit (title + description), delete, drag within a column and between columns.
- Optimistic UI: a drop updates the screen instantly; on server error, roll back and show a message.
- Keyboard drag-and-drop (dnd-kit gives this; keep it working).

## Scope out (on purpose)
Real-time collaboration, sharing boards, comments, labels, attachments, due dates, activity log, emails, password reset.

## Data model
```
users     id, name, email, password
boards    id, user_id → users, name, timestamps
columns   id, board_id → boards (cascade), name, position INT, timestamps
cards     id, column_id → columns (cascade), title, description TEXT NULL, position INT, timestamps
```
Indexes: `columns(board_id, position)`, `cards(column_id, position)`.

### Ordering: integer positions with gaps (the key design decision)
- New items get `position = last + 1000`.
- Moving a card between neighbours A and B: `position = floor((A + B) / 2)`. Top of list: `first / 2`; bottom: `last + 1000`; empty column: `1000`.
- If there's no gap left (A and B are neighbours), **rebalance** that column: renumber to 1000, 2000, 3000… in one transaction, then place the card.
- Why: one UPDATE per move, instead of renumbering every card after it like with 0, 1, 2… indexes.
- The **server** computes the final position from `before_id` / `after_id` (client hints), so clients can't send bogus numbers.

## API (all under `/api`, auth required except register/login)
```
POST   /register, /login        POST /logout    GET /me
GET    /boards                  POST /boards
GET    /boards/{board}          → board + columns + cards nested (one request; eager loading with('columns.cards') = 3 queries, no N+1)
PATCH  /boards/{board}          DELETE /boards/{board}
POST   /boards/{board}/columns  PATCH /columns/{column}   DELETE /columns/{column}
PATCH  /columns/{column}/move   { before_id }   (column directly to the right; null = far right)
POST   /columns/{column}/cards  PATCH /cards/{card}       DELETE /cards/{card}
PATCH  /cards/{card}/move       { column_id, before_id }   (before_id = card to land above; null = bottom — the server finds the other neighbour)
```
- Authorization via **Laravel Policies**: a user may only touch their own boards (and the columns/cards in them).
- Move validation: the target column must be on the same board as the card.
- Responses return the updated item including its new `position`, so the client can reconcile.

## Frontend
- Routes: `/login`, `/register`, `/boards` (list), `/boards/:id` (the board).
- Board page: `DndContext` + one `SortableContext` per column (cards) + one for the columns row.
- Use `DragOverlay` for the dragged card so it looks smooth and doesn't jump.
- Moves: `useMutation` with `onMutate` (update query cache, save the old snapshot), `onError` (restore the snapshot + toast), `onSettled` (refetch the board).
- Inline editing: click a title to edit, Enter saves, Esc cancels.

## Steps (one per session/commit)
1. Scaffold `frontend/` + `backend/`, `/api/health`, deploy hello world (copy eneba-market's Vercel/Render/Docker/CI config).
2. Auth (register/login/logout/me, demo user seed) + frontend login/register + `RequireAuth`.
3. Schema + Policies + boards CRUD API + tests (incl. "user A can't see user B's board").
4. Columns + cards CRUD API + `GET /boards/{id}` nested + tests.
5. Board page UI: render columns/cards, create/edit/delete (no drag yet).
6. Card drag-and-drop: move endpoint (gap positions + rebalance) + dnd-kit + optimistic updates + tests for the position logic.
7. Column drag-and-drop (same pattern).
8. Polish: empty states, loading skeletons, keyboard drag check, mobile/touch check, error toasts.
9. README (live link, demo account, screenshot/GIF, "why gap-based ordering" section) + final deploy check.

## Tests that matter
- Backend: position math (between, top, bottom, empty column, rebalance), move across columns, authorization (other user's card → 403), cross-board move rejected.
- Frontend (Vitest): the position/reorder helper, the optimistic rollback.

## Status (keep updated)
- [x] 1 Scaffold + deploy — live: https://kanban-puce-xi.vercel.app (API: https://kanban-api-mwub.onrender.com, Neon `production`); push to `main` auto-deploys both, CI green
- [x] 2 Auth — register/login/logout/me (Sanctum, 7-day tokens, 6/min limit), demo login (now one throwaway account per visitor, see WANT_TO_FIX #3), /login /register /boards + RequireAuth
- [x] 3 Boards API — boards/columns/cards tables (DB cascades), BoardPolicy (403 for others' boards), /api/boards list/create/show/rename/delete
- [x] 4 Columns + cards API — create/rename/delete columns, create/edit/delete cards (new items at last + 1000), GET /boards/{id} nested (eager loaded), ownership via BoardPolicy
- [x] 5 Board UI — /boards list + create, /boards/:id with inline rename (Enter/Esc/click-away), add/edit/delete columns and cards, saves keep your text on failure, demo Welcome board seeded
- [x] 6 Card drag-and-drop — PATCH /cards/{id}/move with one `before_id` hint (server computes the gap position, rebalances in a locked transaction), dnd-kit mouse + keyboard (Space/arrows/Space, Esc), optimistic with rollback + error banner, screen-reader announcements
- [x] 7 Column drag-and-drop — PATCH /columns/{id}/move { before_id }, shared Position::place for cards + columns, drag by a ⋮⋮ grip (mouse + keyboard Left/Right), optimistic with rollback
- [x] 8 Polish — phone dragging (hold, then drag), loading skeletons, empty-board hint, error message fixed on screen, keyboard drag re-checked; not yet tried on a real phone
- [x] 9 README + final deploy — live link, demo, screenshot, "why gap-based ordering"; live site checked after the last deploy

All planned steps are done. Ideas for later are under "Nice to have" in WANT_TO_FIX.md.
