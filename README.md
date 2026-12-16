# Kanban

A kanban board with smooth drag and drop: boards, columns and cards, with a mouse, a finger or the keyboard.

**[Live demo](https://kanban-puce-xi.vercel.app)**: click "Use demo account" to get your own private board, no sign-up needed.
The server sleeps when nobody uses it, so the first click can take about a minute.

![A card being dragged to another column](docs/board.png)

## What it does

- Create, rename and delete boards, columns and cards. Each user sees only their own.
- Drag cards within and between columns, and reorder columns.
- A drop shows up instantly. If the server can't save it, the board goes back and says so.
- Works with a keyboard (Space to pick up, arrows to move, Space to drop, Esc to cancel), with announcements for screen readers.
- Works on phones: hold a card, then drag it.

## Built with

| Part | Tools | Hosted on |
|---|---|---|
| Frontend | React, TypeScript, Vite, TanStack Query, Tailwind, dnd-kit | Vercel |
| Backend | Laravel (PHP 8.5) REST API, Sanctum tokens | Render (Docker) |
| Database | Postgres | Neon |

GitHub Actions runs the tests, the linter and the build on every push.

## Why gap-based ordering

Every card stores a position number. Numbering them 0, 1, 2… would mean that moving one card to the top renumbers every card
below it. Here positions have gaps instead:

```
A 1000    B 2000    C 3000
move C between A and B  →  A 1000    C 1500    B 2000
```

Only the moved card changes: one database update, however long the list is. After many moves into the same spot the gap runs
out. Then the server renumbers that one list to 1000, 2000, 3000… and places the card, all in one transaction.

The browser never sends a position. It says "put this card above that one", and the server works out the number, so a
client can't send made-up values. The code is in [Position.php](backend/app/Support/Position.php); columns use it too.

## Other choices worth a look

- **Instant moves with rollback** ([board.ts](frontend/src/board.ts)): moves are sent one at a time, in order, and the board
  reloads only after the last one is saved. Otherwise old data from the server could undo a move on screen.
- **A separate account per demo visitor** ([Demo.php](backend/app/Support/Demo.php)), deleted after a day, so visitors can't
  see or change each other's boards.
- **Login limits that can't be dodged with a faked IP address**
  ([AppServiceProvider.php](backend/app/Providers/AppServiceProvider.php)).

Every design decision, with its reason, is in [DECISIONS.md](DECISIONS.md).

## Run it locally

You need PHP 8.5 with Composer, Node 22 and a Postgres database.

```bash
# backend, on http://localhost:8000
cd backend
composer install
cp .env.example .env        # then set DB_URL to your Postgres connection string
php artisan key:generate
php artisan migrate
php -S localhost:8000 -t public

# frontend, on http://localhost:5173 (in a second terminal)
cd frontend
npm install
npm run dev
```

Tests: `npm test` in `frontend`, and `php artisan test` in `backend`. The backend tests wipe their database, so give them their
own one: put its `DB_URL` in `backend/.env.testing`. Without it they are skipped.
