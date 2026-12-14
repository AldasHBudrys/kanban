# Want to fix

Issues noticed along the way, parked so they don't grow the current feature's scope.

## Open

| # | Issue | Noticed |
|---|---|---|
| 6 | **Failed rename loses the typed text**: `InlineEdit` closes before the save answers. Fix: `onSave` returns `Promise<boolean>` (like AddForm); stay open with the text on failure. ~30 min | External review |
| 7 | **Two quick drags can flicker / roll back each other**: the first move's reload or rollback overwrites the second, still-pending move on screen. Fix: give moves a `mutationKey`; reload only when it's the last pending move; on failure with others pending, reload from the server instead of restoring the snapshot. + a Vitest case. ~45 min | External review |
| 8 | **No limits on created data**: no rate limit on logged-in routes, no per-user caps, expired tokens never deleted (no scheduler on Render free). Fix: `throttle:120,1` on the auth group; caps (e.g. 50 boards/user, 30 columns/board, 500 cards/board → 422); delete expired tokens on login. ~1 h | External review |
| 9 | **Small hardening**: (a) security headers in `vercel.json` (CSP `default-src 'self'`, `frame-ancestors 'none'`, `nosniff`, Referrer-Policy); (b) `expose_php=Off` in the Docker image; (c) lowercase emails on register/login; (d) card move requires `before_id` (`present`) like column move. ~1 h | External review |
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
