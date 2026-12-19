# Rolling back the web app safely

**Never re-publish an old `sw.js`.**
- v83's worker deletes every other cache when it activates. That includes the newer app's cache and other sites' caches on the same origin.
- a8b1dfb's worker deletes the newer app's cache.

Either way, tabs that are still open on the newer version lose their screens offline.

## Procedure (owner approval required)

1. Build the version to roll back to, at its exact SHA: `git worktree add /tmp/rb <sha> && (cd /tmp/rb/web && npm ci && npm run build)`.
2. Make the rollback release: `node tools/make_rollback.mjs /tmp/rb/web/dist /tmp/rollback-dist`.
   - It keeps the old app shell and assets byte-for-byte.
   - It writes a worker with the **current** cache policy (version `yalla-vNN-rb-<hash>`). That worker precaches the old files and keeps the cache that was active before it.
   - It never touches other caches.
3. Publish `/tmp/rollback-dist` through the normal release path. Gate it on the exact SHA and on owner approval.
4. Verify the live site as in `docs/RELEASE_CHECKLIST.md`.

## What is tested

`tests/repair_h6_real.sh` runs `tests/repair_h6_real_check.py`, using real Chromium service workers and the real v83 and a8b1dfb builds:

| Direction | Checked |
|---|---|
| Forward | Two tabs left open on the old build. Offline, both open screens they never opened before. A new tab opens the candidate offline. |
| Rollback (made with this tool) | A candidate tab left open still opens unvisited screens offline. A reloaded tab gets the matching old app shell and its assets offline. |
| Both | An unrelated cache and the visitor's local data survive. |

`tests/repair_h6_sw_sim.mjs` covers the same policy in Node, including the first upgrade from a worker that stored no activation order.

Physical iOS/Android update behaviour and the native app's bundled files remain device gates.
