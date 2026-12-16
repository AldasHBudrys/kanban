# Want to fix

Issues noticed along the way, parked so they don't grow the current feature's scope.

## Open

| # | Issue | Noticed |
|---|---|---|

## Nice to have (not needed now)

| Idea | Why |
|---|---|
| Tell visitors the server is waking up when a request takes over ~5 s ("This can take up to a minute") | Render's free tier sleeps, so the first visitor only sees "Please wait…" |
| 16px text in inputs on phones | iPhones zoom the page in when you tap an input with smaller text (the card editor uses 14px) |
| Browser tests for dragging (e.g. Playwright, a new dependency) | Issue 12 was only visible in a real browser; unit tests can't catch it |
| Build the Docker image in CI | A broken Dockerfile currently only shows up when Render deploys |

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
| 10 | Phone drag didn't work reliably | `TouchSensor`: hold 200 ms, then drag; swiping still scrolls and a tap still opens the editor. Edge scrolling slowed to about one column a second | Step 8 |
| 11 | One odd live drop landed back in To do | Explained, no change: it happens only when the mouse jumps once and releases at once, as automation does. 9 of 9 drags with two or more mouse moves landed and saved correctly on live | Step 8 |
| 12 | A card or column dragged for over a second jumped back until the save finished (mouse too) | The board reloaded at the drop, before the move was saved. It no longer reloads by itself while anything is saving | Step 8 |
