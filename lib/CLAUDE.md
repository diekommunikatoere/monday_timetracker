# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What lives here

`lib/` is the server-side business-logic layer. Every API route in `app/api/` imports from here; nothing in `lib/` imports from `app/`.

| Sub-module | Responsibility |
|---|---|
| `database.ts` | Time-entry and timer CRUD, soft-delete lifecycle, board/item upsert |
| `database/users.ts` | monday-to-Supabase user identity bridge (`findOrCreateUserByMondayId`) |
| `redis.ts` | `cacheHelper` wrapper (get/set/del/clearPattern/keys) + raw `redis` client |
| `monday.ts` | monday GraphQL API client — board/task queries, item details |
| `monday-auth.ts` | JWT verification (`verifyMondayJwt`) |
| `monday/client.ts` | `createMondayClient()` — the only `ApiClient` factory; pins every call to `MONDAY_API_VERSION` |
| `monday/columnSync.ts` | monday-side column primitives — fetch/filter board columns, `updateColumnValue(WithRetry)`, column cache. Used by the `columnSync.ts` orchestrator. |
| `monday/utils.ts` | Column-type compatibility metadata (`COMPATIBLE_COLUMN_TYPES`) |
| `monday/webhooks.ts` | Webhook registration and reconciliation per board |
| `columnSync.ts` | **Orchestrator** — computes totals (via Postgres RPCs), writes them to monday in one `change_multiple_column_values` call per item, and logs one `item_sync_log` row per item sync. This is the entry point for callers. |
| `abrechnung.ts` | **Read-only** Abrechnung (budget rollup) orchestrator — loads budget boards, rolls up linked job items' time/cost/remaining-budget via the same RPC family as `columnSync.ts`. Never writes to monday. |
| `auswertung.ts` | **Read-only** Auswertung (per-user weekly utilization) orchestrator — cross-board per-user billable/non-billable split via `get_users_time_by_role`. Supabase-only, no monday calls at all. |
| `supabase/server.ts` | `supabaseAdmin` (service-role, RLS-bypassing) — all server DB access |
| `supabase/client.ts` | `supabase` (anon key) — client-side real-time subscriptions only |
| `supabase/pagination.ts` | Paginates past Supabase's 1 000-row cap |
| `database/permissions.ts` | `permission_grant` CRUD + `getEffectivePermissions` / `hasPermission` (admins implicitly hold all; team grants match `user_profiles.team_ids`) + `listAccountUsers` |
| `permissions/index.ts` | Barrel over `keys` / `timeEntry` / `routes` — import from here |
| `permissions/keys.ts` | Isomorphic registry of permission keys (`PERMISSIONS`) and their German UI definitions |
| `permissions/timeEntry.ts` | Ownership + `manage_others` permission flags (`getTimeEntryPermissions`), editable-field whitelists |
| `permissions/routes.ts` | Route-level access gating (`canAccessRoute`) — admin-only for `/admin`; admin or `analytics.auswertung` for `/dashboards/analytics/auswertung` |
| `time/calculations.ts` | Local-timezone time math helpers (all values in **seconds**) |
| `time/formatting.ts` | Display formatters — see `formatTime` trap below |
| `settings.ts` | Generic `app_settings` key/value store (`getSetting` with 10 s cache + last-good fallback, `setSetting`) |
| `sentinel/` | Deferred, deduplicated column syncs for monday webhook events — Sentinel (rules) → Pipe (Redis) → Valve (timer/lock) → Outlet (drain). Barrel exports `sentinel`, `valve`, `getSentinelStatus`; see the Sentinel section in the root CLAUDE.md |
| `store-utils.ts` | `useHydration` / `useSSRSafeValue` — SSR hydration gate for persisted Zustand stores |
| `utils.ts` | Barrel: re-exports `./time` and `./permissions` |
| `monday-browser-sdk.ts` | Lazily-constructed, memoized browser-only monday embed SDK singleton (`getMondaySdk`) — defers `mondaySdk()` construction past module load so Next.js SSR never builds the deprecated server SDK |
| `version.ts` | `APP_VERSION` from `package.json` (build-time constant) |

## Critical invariants

### Two Supabase clients — never mix them
- `supabaseAdmin` (`lib/supabase/server.ts`) — service-role key, bypasses RLS. **Never import into client-side code** (`use client` components, stores).
- `supabase` (`lib/supabase/client.ts`) — anon key, respects RLS. Used only for real-time subscriptions on the client.

### Monday IDs ≠ Supabase UUIDs
`verifyMondayJwt` returns `userId` / `accountId` that are **monday IDs** (integers as strings). Internal DB operations use `user_profiles.id` (a UUID). Always resolve via `getUserProfileByMondayId` or `findOrCreateUserByMondayId` from `database/users.ts` before touching time entries.

### Cache invalidation after every write
After any write to `time_entry`, call both:
```ts
await cacheHelper.del(`${CACHE_PREFIX}${id}`);        // per-entry
await cacheHelper.clearPattern(`${CACHE_PREFIX}*`);   // list caches
```
`CACHE_PREFIX = "time_entry:"`, TTL is 300 s. Skipping this causes stale reads that survive across requests.

### Time math lives in Postgres, not TypeScript
Elapsed time and all timer state transitions are handled by RPC functions — `timer_start`, `timer_pause`, `timer_resume`, `timer_park`, `timer_finalize`, `timer_reset`, `get_active_timers` (2-table model; see root `CLAUDE.md`'s Timer architecture). Do not reimplement this logic in TypeScript. The older `finalize_segment`/`finalize_time_entry`/`get_timer_session_with_elapsed`/`soft_reset_timer` RPCs were dropped in the timer redesign (`supabase/migrations/030_timer_rls_realtime_drop_session.sql`) — their TS result types still linger in `types/database/database.types.ts` but are dead (see `types/CLAUDE.md`).

### Column sync: one module, one write per item
`lib/columnSync.ts` is both orchestrator and writer — callers use `syncAfterFinalize`, `syncAfterUpdate`, `syncAfterDelete` (or `syncItemColumns` directly). It reads board/column config from the DB, computes every configured column value once (`computeColumnValues`; each Postgres RPC runs at most once), and writes them with a **single** `change_multiple_column_values` mutation (`updateItemColumnValues`). A permanently failing batch falls back to per-column `updateColumnValue` so one bad column (e.g. deleted in monday) doesn't block the rest; a transient failure (`isTransientMondayError`: network, 429/5xx, complexity/rate-limit codes) is retried with back-off and does not fall back. Both write paths build values with `formatColumnValue` (`long_text` → `{ text }`, 2000-char limit enforced before the write).

Each item sync logs **one** `item_sync_log` row (all columns in `columns`). `triggeredBy` is split by `resolveTrigger`: a UUID becomes `trigger_source = 'user'` + `actor_id`; any other string (`"webhook:monday-move"`) is stored as `trigger_source`. The legacy per-column `sync_log` is no longer written (read-only history).

### Redis `hard_delete:*` is a deferred work queue
`softDeleteTimeEntry` writes a `hard_delete:${id}` key with a 5 s TTL. The cleanup cron drains this queue to trigger column syncs and eventual hard deletes. `restoreTimeEntry` removes the key to cancel. Do not delete `hard_delete:*` keys outside of the restore/cleanup paths.

## Known traps

**`formatTime` takes milliseconds, not seconds.** Despite the parameter name `seconds`, the implementation divides by 1 000. Passing actual seconds will produce values 1 000× too small. See `lib/time/formatting.ts`. Don't confuse it with `formatTime(seconds, format)` in `lib/columnSync.ts` — same name, but it takes **seconds** (formats monday column values).

**Undo token is not a signed JWT.** `softDeleteTimeEntry` returns a base64-encoded JSON payload `{ entryId, userId, exp }` where `userId` is the **actor** who deleted. It prevents accidental misuse but is not cryptographically verified — `restoreTimeEntry` requires the token's `userId` to equal the actor and checks the actor owns the entry or holds `time_entries.manage_others`.

**Time-entry writes take an actor, not an owner.** `insertTimeEntry` / `updateTimeEntry` / `softDeleteTimeEntry` / `restoreTimeEntry` take `actorId` plus `{ canManageOthers }` (resolved by the route via `hasPermission`); they stamp `created_by`/`updated_by`/`deleted_by` with the actor and throw errors carrying `statusCode` 403/400 that routes map to responses. Reassigning (`user_id`) is only in the privileged whitelist and requires a target profile in the actor's monday account.

**`getMondayContext` in `monday.ts` is deprecated.** It parses the `monday-context` header (legacy). Prefer `verifyMondayJwt` from `monday-auth.ts` for all new routes.

**`supabase/pagination.ts` keyset cursor must be unique and sorted.** Mid-pagination inserts can be missed; range pagination is safer for stable data sets.

## Adding a new sync entry point

1. Call `getBoardConfig(boardId)` + `getColumnMappings(boardId)` to read config.
2. Use Postgres RPCs (`get_item_total_time`, `get_item_time_by_role`, `calculate_remaining_budget`) for time data — no in-TypeScript aggregation.
3. Pass results to `syncItemColumns(itemId, boardId, ...)` from `lib/columnSync.ts`, or use `queueItemSync` for burst-tolerant queuing.
4. Handle the sub-item redirect: `syncItemColumns` looks up `monday_item.parent_item_id` and redirects to the parent item's columns.
