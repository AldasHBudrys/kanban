# Want to fix

Issues noticed along the way, parked so they don't grow the current feature's scope.

## Open

| # | Issue | Noticed |
|---|---|---|
| 10 | **Phone drag probably broken**: `touch-manipulation` + `PointerSensor` lets the browser treat a touch-drag as scrolling. Fix: `TouchSensor` with a ~200 ms press delay (scrolling still works) and mouse via `MouseSensor`; check in phone emulation. Belongs to step 8. ~45 min | External review |
| 11 | **One odd live drop** (dropped on In progress, saved in To do) seen with the Chrome extension, not reproduced with scripted drags. Re-try by hand on the live site during step 8. | External review |

## Fixed

| # | Issue | Fix | When |
|---|---|---|---|
| 1 | Mixed LF/CRLF line endings, git warned on commits | `.gitattributes` `* text=auto eol=lf` (repo was already all LF; this makes it independent of local git settings) | After step 7 |
| 2 | Demo Welcome board only came back on the next deploy | Demo login recreates it when the demo user has no boards (`DemoUserSeeder::welcomeBoard`) | After step 7 |
| 3 | Shared demo account got vandalised | `POST /api/demo` gives each visitor a throwaway account (`App\Support\Demo`), pruned after 24 h with its tokens; shared account removed by migration | Batch 1 |
| 4 | Login rate limit was bypassable (confirmed on live: spoofed `X-Forwarded-For` never hit 429) | Limit per email (6/min) + per last `X-Forwarded-For` entry (30/min), which the client can't fake | Batch 1 |
| 5 | Double Enter created duplicates | `AddForm` ignores submits while a save is pending | Batch 1 |
| 6 | Failed rename lost the typed text | `InlineEdit` closes only once `onSave` gives true; on failure it stays open with your text | Batch 2 |
| 7 | Two quick drags could flicker / roll back each other | Moves are sent one at a time (mutation `scope`); only the last save to finish reloads the board (`reloadBoard`) | Batch 2 |
| 8 | No limits on created data | 120 requests/min per user; 50 boards per user, 30 columns and 500 cards per board (422 with a reason the page shows); expired tokens deleted on each login | Batch 3 |
| 9 | Small hardening | Security headers in `vercel.json`, `expose_php=Off` in the Docker image, emails lowercased (+ migration), card move requires `before_id` | Batch 3 |
