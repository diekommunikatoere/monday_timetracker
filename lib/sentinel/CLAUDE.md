# CLAUDE.md — `lib/sentinel/`

Moved out of the root CLAUDE.md, which keeps a pointer. Loads only when working in this directory.

## Sentinel (deferred, deduplicated column syncs)

`lib/sentinel/` batches the column syncs triggered by **monday webhooks** (item moved / trashed / restored, subitem re-parented). Time-entry syncs (`syncAfterFinalize`, delete, undo, `queueItemSync`) are untouched and stay live.

| Part | Job |
|---|---|
| **Sentinel** (`sentinel.ts`, `rules.ts`) | Decides. `observe(observation)` matches a code registry of rules (trigger → condition → action) and enqueues the resulting sync targets. Never syncs itself, except as the inline fallback. |
| **Pipe** (`pipe.ts`) | A batch of pending targets in Redis (hash: item id → `PipeEntry`). One **open** Pipe receives work; **sealed** Pipes wait to be drained. |
| **Valve** (`valve.ts`) | Seals the open Pipe (atomic `RENAME`) on a timer and hands sealed Pipes to the Outlet. Admin-closable (work keeps collecting). |
| **Outlet** (`outlet.ts`) | Drains a sealed Pipe: resolves each target against the *current* `monday_item` row, calls `syncItemColumns`, requeues failures (max 5 attempts). |

Principles: **queue what's stale, never what changed** (an entry means "recompute this item's columns from the DB", so duplicates collapse); **resolve late** (board/existence are read at drain time); **never worse than today** (Redis down, timeout or kill switch ⇒ inline `syncItemColumns`).

- **Redis**: own ioredis client (`lib/sentinel/redis.ts`, 2 s per-call timeout; `lib/redis.ts` untouched). Keys `sentinel:<RAILWAY_ENVIRONMENT_NAME|local>:` + `pipe:open`, `pipe:sealed:<uuid>`, `valve:lock` (cross-process cycle lock, renewed per batch), `status` (best-effort JSON for the admin tab).
- **Runtime state** lives on `globalThis.__sentinel` (`state.ts`): `instrumentation.ts` is a separate bundle from route handlers, so module-level state is not shared.
- **Armed by work, not a loop**: `enqueue` arms a one-shot timer; after a cycle the Valve re-arms only while work remains, so an idle app can sleep (Railway sleeps a service 5–10 min after its last outbound traffic; hence the 120 s interval cap). `register()` in `instrumentation.ts` schedules a boot-recovery cycle 10 s after every start/wake.
- **Settings**: `app_settings` row `sentinel` (`intervalSeconds` 15–120, default 60; `valveOpen`), read through `lib/settings.ts` (10 s in-process cache, keeps the last good value on DB errors). Admin tab **Sentinel** → `/api/admin/sentinel` (GET status, PATCH settings, POST run-now).
- **Kill switch** `SENTINEL_DISABLED=1` gates only intake (inline syncs, no enqueue). Boot recovery and drain re-arms still run so queued work is never stranded; a closed Valve still holds work until opened.
- Sync log: Sentinel-driven syncs record `trigger_source = 'sentinel:<observation type>'` in `item_sync_log`.
- Rollback: confirm open queue and sealed count are 0 in the admin tab (use "Jetzt ausführen") before reverting the code, otherwise queued syncs are lost.
