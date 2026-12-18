# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What lives here

`lib/` is the server-side business-logic layer. Every API route in `app/api/` imports from here; nothing in `lib/` imports from `app/`.

| Sub-module | Responsibility |
|---|---|
| `api-client/` | Client-only browser HTTP client (`api`), wired to the monday session token from `useMondayStore`; pure tested request factory and `ApiError` live in `client.ts` |
| `database.ts` | Time-entry reads (`getAllUserTimeEntries`, `getItemTimeEntries`) and board/item dimension upserts |
| `time-entries/` | Time-entry write boundary: pure rules factory (`writes.ts` / `createTimeEntryWrites`), ports (`ports.ts`), Supabase repository (`supabase-repository.ts`), column-sync adapter (`column-sync-port.ts`), and wired barrel (`index.ts` exporting `timeEntryWrites` and `actorOf`) |
| `database/users.ts` | monday-to-Supabase user identity bridge (`findOrCreateUserByMondayId`) |
| `redis.ts` | `cacheHelper` wrapper (get/set/del/clearPattern/keys) + raw `redis` client for monday API caches and `sync_queue:*` |
| `monday.ts` | monday GraphQL API client — board/task queries, item details |
| `monday-auth.ts` | JWT verification (`verifyMondayJwt`) |
| `caller/` | Route authentication wrapper (`withCaller` in `index.ts`, pure testable factory `createWithCaller` in `caller.ts`) with memoized `caller.profile()` / `caller.can()` and error mapping |
| `http-error.ts` | `HttpError` class and `toErrorResponse` mapper (`{ error, ...extra }` or generic 500 `"Interner Serverfehler"`) |
| `monday/client.ts` | `createMondayClient()` — the only `ApiClient` factory; pins every call to `MONDAY_API_VERSION` |
| `monday/columnSync.ts` | monday-side column primitives — fetch/filter board columns, `updateColumnValue(WithRetry)`, column cache. Used by the `columnSync.ts` orchestrator. |
| `monday/utils.ts` | Column-type compatibility metadata (`COMPATIBLE_COLUMN_TYPES`) |
| `monday/webhooks.ts` | Webhook registration and reconciliation per board |
| `columnSync.ts` | **Orchestrator** — computes totals (via Postgres RPCs), writes them to monday in one `change_multiple_column_values` call per item, and logs one `item_sync_log` row per item sync. This is the entry point for callers. |
| `abrechnung.ts` | **Read-only** Abrechnung (budget rollup) orchestrator — loads budget boards, rolls up linked job items' time/cost/remaining-budget via the same RPC family as `columnSync.ts`. Never writes to monday. |
| `auswertung/` | **Read-only** Auswertung (per-user weekly utilization) — cross-board per-user billable / non-billable / draft split via `get_users_time_by_role`. Pure rollup factory `createAuswertungLoader` in `loader.ts` (tested with fake ports); `index.ts` wires it to Supabase as `getAuswertungData`. No monday calls at all. |
| `supabase/server.ts` | `supabaseAdmin` (service-role, RLS-bypassing) — all server DB access |
| `supabase/client.ts` | `supabase` — browser Realtime only; `accessToken` comes from `realtimeAuth` (minted JWT, anon fallback) |
| `supabase/realtime-token.ts` | Pure ES256 signer for the per-user Realtime JWT (`signRealtimeToken`, `parseSigningJwk`) |
| `supabase/realtime-token.server.ts` | `mintRealtimeToken` — reads `SUPABASE_JWT_SIGNING_KEY` lazily; `server-only` |
| `supabase/realtime-auth.ts` | Client token provider: pure `createRealtimeTokenProvider` (cache, single-flight, refresh, 401 → session refresh) + wired `realtimeAuth` (lazy `import()` only, no static store/client imports) |
| `supabase/realtime-channel.ts` | Pure `createResilientChannel` factory (recreate on CLOSED/error/visible/anon-join, backoff, unique topics) |
| `supabase/resilient-channel.ts` | Wired `subscribeResilient` — the only way to open a browser Realtime channel |
| `supabase/pagination.ts` | Paginates past Supabase's 1 000-row cap |
| `database/permissions.ts` | `permission_grant` CRUD + `getEffectivePermissions` / `hasPermission` (admins implicitly hold all; team grants match `user_profiles.team_ids`) + `listAccountUsers` |
| `permissions/index.ts` | Barrel over `keys` / `timeEntry` / `routes` — import from here |
| `permissions/keys.ts` | Isomorphic registry of permission keys (`PERMISSIONS`) and their German UI definitions |
| `permissions/timeEntry.ts` | Ownership + `manage_others` permission flags (`getTimeEntryPermissions`), editable-field whitelists |
| `permissions/routes.ts` | Route-level access gating (`canAccessRoute`) — admin-only for `/admin`; admin or `analytics.auswertung` for `/dashboards/analytics/auswertung` |
| `time/calculations.ts` | Local-timezone time math helpers (all values in **seconds**), plus `parseLocalDay`/`formatLocalDay` for Mantine's `YYYY-MM-DD` picker values |
| `time/formatting.ts` | Display formatters — see `formatTime` trap below |
| `settings.ts` | Generic `app_settings` key/value store (`getSetting` with 10 s cache + last-good fallback, `setSetting`) |
| `sentinel/` | Deferred, deduplicated column syncs for monday webhook events — Sentinel (rules) → Pipe (Redis) → Valve (timer/lock) → Outlet (drain). Barrel exports `sentinel`, `valve`, `getSentinelStatus`; see [sentinel/CLAUDE.md](sentinel/CLAUDE.md) |
| `dashboard-paths.ts` | Client-safe: `DASHBOARD_PATHS` (views remembered as the last view) and `resolveStartPath(saved, user)` — the start view, falling back to `/dashboards` for unknown or forbidden values (via `canAccessRoute`) |
| `store-utils.ts` | `useHydration` / `useSSRSafeValue` — SSR hydration gate for persisted Zustand stores |
| `utils.ts` | Barrel: re-exports `./time` and `./permissions` |
| `monday-browser-sdk.ts` | Lazily-constructed, memoized browser-only monday embed SDK singleton (`getMondaySdk`) — defers `mondaySdk()` construction past module load so Next.js SSR never builds the deprecated server SDK |
| `version.ts` | `APP_VERSION` from `package.json` (build-time constant) |

`api-client/index.ts` is the first `lib/` module that imports from `stores/`; it is client-only. Keep its tested factory in `client.ts` free of stores, React, Supabase, and Redis.

## Critical invariants

### Two Supabase clients — never mix them
- `supabaseAdmin` (`lib/supabase/server.ts`) — service-role key, bypasses RLS. **Never import into client-side code** (`use client` components, stores).
- `supabase` (`lib/supabase/client.ts`) — publishable key + minted `authenticated` JWT for Realtime, respects RLS. Used only for Realtime on the client, through `subscribeResilient`.

### Monday IDs ≠ Supabase UUIDs
`verifyMondayJwt` returns `userId` / `accountId` that are **monday IDs** (integers as strings). Internal DB operations use `user_profiles.id` (a UUID). Always resolve via `getUserProfileByMondayId` or `findOrCreateUserByMondayId` from `database/users.ts` before touching time entries.

### Time math lives in Postgres, not TypeScript
Elapsed time and all timer state transitions are handled by RPC functions — `timer_start`, `timer_pause`, `timer_resume`, `timer_park`, `timer_finalize`, `timer_reset`, `get_active_timers` (2-table model; see root `CLAUDE.md`'s Timer architecture). Do not reimplement this logic in TypeScript. The older `finalize_segment`/`finalize_time_entry`/`get_timer_session_with_elapsed`/`soft_reset_timer` RPCs were dropped in the timer redesign (`supabase/migrations/030_timer_rls_realtime_drop_session.sql`) — their TS result types still linger in `types/database/database.types.ts` but are dead (see `types/CLAUDE.md`).

### Column sync: one module, one write per item
`lib/columnSync.ts` is both orchestrator and writer — `lib/time-entries/column-sync-port.ts` delegates to `syncAfterFinalize` / `queueItemSync` (resolving subitems up front via `resolveEffectiveSyncTarget`). It reads board/column config from the DB, computes every configured column value once (`computeColumnValues`; each Postgres RPC runs at most once), and writes them with a **single** `change_multiple_column_values` mutation (`updateItemColumnValues`). A permanently failing batch falls back to per-column `updateColumnValue` so one bad column (e.g. deleted in monday) doesn't block the rest; a transient failure (`isTransientMondayError`: network, 429/5xx, complexity/rate-limit codes) is retried with back-off and does not fall back. Both write paths build values with `formatColumnValue` (`long_text` → `{ text }`, 2000-char limit enforced before the write).

Each item sync logs **one** `item_sync_log` row (all columns in `columns`). `triggeredBy` is split by `resolveTrigger`: a UUID becomes `trigger_source = 'user'` + `actor_id`; any other string (`"webhook:monday-move"`) is stored as `trigger_source`. The legacy per-column `sync_log` is no longer written (read-only history).

### Soft deletes are kept 7 days, then purged by pg_cron
`timeEntryWrites.remove` only sets `deleted_at` and queues the column sync (the rollup RPCs exclude `deleted_at` rows, so the columns drop the time right away). The row stays for 7 days so undo and a future trash view can bring it back; the pg_cron job `purge-expired-soft-deletes` then calls `public.purge_expired_soft_deletes()`, which hard-deletes expired entries and monday items trashed for more than 31 days together with their entries, without another column sync. Both retention periods live only in that SQL function. There is no Redis involvement (the old `hard_delete:*` queue is gone). Running/paused timers cannot be soft-deleted: `timer_start`'s single-active-timer guard ignores `deleted_at`, so a deleted active timer would block new timers for the whole retention.

## Known traps

**Parse picker days with `parseLocalDay`, never `new Date("YYYY-MM-DD")`.** Mantine date pickers return `YYYY-MM-DD` strings; `new Date` parses those as UTC midnight, which is the previous day west of UTC. `parseLocalDay` returns local midnight; `formatLocalDay` is its inverse.

**`formatTime` takes milliseconds, not seconds.** Despite the parameter name `seconds`, the implementation divides by 1 000. Passing actual seconds will produce values 1 000× too small. See `lib/time/formatting.ts`. Don't confuse it with `formatTime(seconds, format)` in `lib/columnSync.ts` — same name, but it takes **seconds** (formats monday column values).

**Undo token is not a signed JWT.** `timeEntryWrites.remove` (`lib/time-entries/writes.ts`) returns a base64-encoded JSON payload `{ entryId, userId, exp }` where `userId` is the **actor** who deleted. It prevents accidental misuse but is not cryptographically verified — `timeEntryWrites.restore` requires the token's `userId` to equal the actor and checks the actor owns the entry or holds `time_entries.manage_others`. The token is valid for 10 min (`UNDO_WINDOW_MS`), far longer than the 10 s client notification, so a slow click never fails.

**Every time-entry write goes through `timeEntryWrites` (`lib/time-entries/`).** Routes build an `Actor` with `await actorOf(caller)` and delegate to `timeEntryWrites.create` / `update` / `finalize` / `remove` / `restore` / `removeMany`. The module owns privilege checks (calling `canManageOthers()` only when needed), merged-entry assignment validation, partial draft assignment (`undefined` keeps stored, `null` clears), optimistic locking (409), actor stamping (`created_by`/`updated_by`/`deleted_by`), column-sync triggers, and consistent `HttpError` statuses (400/403/404/409).

**`supabase/pagination.ts` keyset cursor must be unique and sorted.** Mid-pagination inserts can be missed; range pagination is safer for stable data sets.

## Adding a new sync entry point

1. Call `getBoardConfig(boardId)` + `getColumnMappings(boardId)` to read config.
2. Use Postgres RPCs (`get_item_total_time`, `get_item_time_by_role`, `calculate_remaining_budget`) for time data — no in-TypeScript aggregation.
3. Pass results to `syncItemColumns(itemId, boardId, ...)` from `lib/columnSync.ts`, or use `queueItemSync` for burst-tolerant queuing.
4. Handle the sub-item redirect: `syncItemColumns` looks up `monday_item.parent_item_id` and redirects to the parent item's columns.
