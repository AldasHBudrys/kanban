# Want to fix

Issues noticed along the way, parked so they don't grow the current feature's scope.

## Open

| # | Issue | Noticed |
|---|---|---|

## Fixed

| # | Issue | Fix | When |
|---|---|---|---|
| 1 | Mixed LF/CRLF line endings, git warned on commits | `.gitattributes` `* text=auto eol=lf` (repo was already all LF; this makes it independent of local git settings) | After step 7 |
| 2 | Demo Welcome board only came back on the next deploy | Demo login recreates it when the demo user has no boards (`DemoUserSeeder::welcomeBoard`) | After step 7 |
