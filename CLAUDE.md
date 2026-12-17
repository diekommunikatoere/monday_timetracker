# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

A time-tracking app that runs **embedded inside monday.com** as a dashboard widget / sidebar item view. Users track time with a timer or manual entries; data lives in Supabase (PostgreSQL) and is cached in Redis. Finalized time is pushed back to monday.com board columns (total time, time-by-role, remaining budget).

Stack: Next.js 16 (App Router) · React 19 · Supabase · Redis (ioredis) · monday.com SDK + GraphQL API · Mantine UI · Zustand.

## Commands

```bash
npm run dev         # next dev (default port 3000; widget runs at PORT 8301 in monday)
npm run build       # next build  — also the typecheck gate (noEmitOnError + strict route types)
npm run start        # production server
npm run lint         # oxlint (npm run lint:fix to auto-fix)
npm run fmt          # oxfmt (npm run fmt:check for CI-style check-only)
npm test             # vitest run (unit tests in node environment; npm run test:watch for watch mode)
npm run test-storybook  # vitest run --project storybook (every story's render + play function + a11y, headless Chromium via Playwright)
npm run expose      # mapps tunnel:create -p 8301  (monday Apps CLI tunnel for live widget testing)
npm run db:migrate  # supabase db push  (CLI 3.x: pushes to the LOCAL stack)
npm run db:migrate-remote  # supabase db push --remote  (prod; run with --dry-run first)
npm run storybook   # storybook dev -p 6006  (local UI workshop; build-storybook for static compile check)
```

Linting/formatting migrated from ESLint/Prettier to oxc (`oxlint` + `oxfmt`, config in `.oxlintrc.json` / `.oxfmtrc.json`); see `.git-blame-ignore-revs` for the repo-wide reformat commit. Vitest runs two projects from `vitest.config.ts`: `unit` (`npm test`, `node` environment, `**/*.test.ts`) using in-memory adapters and fake `fetch`, and `storybook` (`npm run test-storybook`, `@storybook/addon-vitest` in headless Chromium). Storybook (`@storybook/nextjs-vite`) covers visual/a11y stories under `stories/components/` (excluded from `next build` via `tsconfig.json`). `npm test`, `npm run test-storybook`, `npm run build`, and `npm run build-storybook` are the test/compile gates. Keep every `storybook` / `@storybook/*` package on the same version: a skew (e.g. core newer than `@storybook/react`) breaks the preset load and every story test fails with `NoRenderFunctionError`. Migrations live in `supabase/migrations/` and are applied with the Supabase CLI (`supabase db push` / `supabase db reset` locally, `supabase migration new <name>` to create).

> Note: `SETUP.md` and `.github/copilot-instructions.md` describe a local Docker-Compose + local-Supabase workflow and npm scripts (`db:reset`, `redis:gui`, `services:start`, etc.) that **no longer exist** in `package.json`. Treat those docs as historical. `.env.local` points at a **remote** Supabase project and a `REDIS_URL`; there is no `docker-compose.yml`.

## Authentication (read this before touching any API route)

The app has **no auth of its own** — identity comes from monday.com via a **signed JWT session token**:

- **Client**: gets the token via `monday.get("sessionToken")` (see `stores/mondayStore.ts`) and sends every API request with `Authorization: Bearer <sessionToken>`.
- **Server**: wrap every user/admin route handler with `withCaller(handler, { admin? })` from [lib/caller/index.ts](lib/caller/index.ts) (built on `verifyMondayJwt` in [lib/monday-auth.ts](lib/monday-auth.ts)). It checks the `Authorization` header (401), verifies the JWT with `MONDAY_SIGNING_SECRET` (401), enforces `{ admin: true }` (403), and maps thrown errors via `toErrorResponse` in [lib/http-error.ts](lib/http-error.ts) (`HttpError` → its status + `{ error, ...extra }`; unexpected errors → 500 `"Interner Serverfehler"`).
- Inside the handler, `caller.mondayUserId` / `caller.accountId` are the **monday** IDs; call `await caller.profile()` (memoized, throws 404 if missing) for the internal `user_profiles` row, and `await caller.can(PERMISSIONS.…)` (memoized; admins always `true`) for permission checks. Throw `new HttpError(status, message)` for HTTP error responses.

The standard route preamble (copy this shape — see [app/api/time-entries/route.ts](app/api/time-entries/route.ts)):

```typescript
export const GET = withCaller(async (request, caller) => {
	const userProfile = await caller.profile();
	if (!(await caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES))) {
		throw new HttpError(403, "Keine Berechtigung");
	}
	// dynamic routes receive `ctx: RouteContext<"/api/...">` as the 3rd arg
});
```

Webhook (`/api/webhooks/monday`) and cron routes are **not** user-authenticated — see below.

### Permissions

Beyond monday admins, access is granted through DB-backed **permissions**: rows in `permission_grant` (migration 043) that give a named permission to a `user_profiles.id` **or** a monday team id. v1 keys (in [lib/permissions/keys.ts](lib/permissions/keys.ts), which also holds the German UI copy): `time_entries.manage_others` (create/edit/reassign/delete other users' time entries) and `analytics.auswertung` (Auswertung dashboard; Abrechnung stays ungated). monday admins (`session.isAdmin`) implicitly hold every permission — no grant needed.

- **Server**: `getEffectivePermissions(profile, isAdmin)` / `hasPermission(...)` in [lib/database/permissions.ts](lib/database/permissions.ts) (uncached, so revocation applies on the next request). Team grants match against `user_profiles.team_ids`, which are refreshed from monday on every app boot (`/api/auth/monday-user`) — a team change only takes effect after that user reloads the app.
- **Client**: `/api/auth/monday-user` returns `permissions`; they live in `userStore.permissions`, read via `useHasPermission(key)`. UI gating only — routes always re-check.
- Admins manage grants in the **Berechtigungen** tab of `/admin` (`/api/admin/permissions`, `/api/admin/monday/teams`). User pickers (`GET /api/users`, `useAssignableUsers`) list only `user_profiles` of the caller's monday account, never the monday API.
- After deploying migration 043 to an environment, an admin must grant `analytics.auswertung` manually — the old `NEXT_PUBLIC_ANALYTICS_TEAM_IDS` env var was removed with no seed.

## Timer architecture (2-table model)

Originally a 3-table design; migrations 023–032 ("timer 2-table redesign") dropped `timer_session` entirely (030) in favor of a `timer_state` enum on `time_entry` itself. A live timer **is** a non-finalized `time_entry` row — there's no separate session table anymore:

1. **`time_entry`** — the record itself, discriminated by `timer_state` (`running | paused | parked | finalized`), replacing the old `is_draft` boolean. `parked` is what "saved as draft" now means (formerly `is_draft = true` with no session).
2. **`timer_segment`** — individual run/pause intervals, referencing the owning entry directly via `entry_id` (the old `session_id` FK is gone). **No boolean flags**: a running segment has `end_time IS NULL`; a finished/paused segment has both timestamps. Elapsed time = sum of completed segment durations; pauses are simply the gaps between segments.

Time math and all state transitions happen in **Postgres RPC functions** (`timer_start`, `timer_pause`, `timer_resume`, `timer_park`, `timer_finalize`, `timer_reset`, `get_active_timers`, defined mainly in `025_timer_functions.sql` and superseded by later migrations in the same series), not in TypeScript — keep the source of truth there. Only one active (`running`/`paused`) timer per user is allowed: `timer_start` raises `ACTIVE_TIMER_EXISTS` (mapped to HTTP 409) if one already exists — a `parked` entry doesn't count as active (interim guard, `027_timer_start_single_timer_guard.sql`; meant to be lifted once multi-timer UI confirmation ships).

Timer API routes under `app/api/timer/`: `GET /` (active timers via `get_active_timers`, replaces the old `GET /session`), `start`, `pause`, `resume`, `park` (save as draft — replaces the old `soft-reset`), `reset` (discard via `timer_reset`, cascades to segments), `comment` (debounced auto-save of the live entry's comment — a direct `UPDATE`, no RPC), `finalize` (promote to a durable finalized entry; pass `asDraft: true` to instead keep it `parked` while still applying the explicit time window/role).

## Data layer & caching

- **`supabaseAdmin`** ([lib/supabase/server.ts](lib/supabase/server.ts), service-role key `NEXT_SUPABASE_SECRET_KEY`) — all server-side DB work. RLS-bypassing; never import into client code.
- **`supabase`** ([lib/supabase/client.ts](lib/supabase/client.ts), publishable key `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY`) — browser Realtime only. Realtime authenticates as `authenticated` with a short-lived ES256 JWT the server mints per user (`sub` = `user_profiles.id`, `account_id` claim; `lib/supabase/realtime-token*.ts`, signed with `SUPABASE_JWT_SIGNING_KEY`), delivered at boot by `/api/auth/monday-user` and refreshed via `/api/auth/realtime-token`; until then it falls back to anon. Subscribe only through `subscribeResilient` ([lib/supabase/resilient-channel.ts](lib/supabase/resilient-channel.ts)), which joins only after auth is in place and recreates channels on expiry/close. The browser makes no PostgREST calls (roles come from `GET /api/roles`): since migration 055 a PostgREST `db_pre_request` hook (`private.deny_authenticated_rest`, set on the `authenticator` role) answers every REST/GraphQL request as `authenticated` with 403. Reset `pgrst.db_pre_request` before changing or dropping that function, or every PostgREST request fails.
- **Redis** ([lib/redis.ts](lib/redis.ts)) via `cacheHelper.get/set/del/clearPattern`. Holds the monday API caches (`monday:*`) and the `sync_queue:*` keys for deferred column syncs. Time-entry reads are not cached.
- **Time-entry writes** ([lib/time-entries/index.ts](lib/time-entries/index.ts)): every user-facing write (`create`, `update`, `finalize`, `remove`, `restore`, `removeMany`) goes through `timeEntryWrites` with `await actorOf(caller)`. All write rules (privilege, target user, merged-entry finalized assignment, partial draft assignment, optimistic locking, undo tokens, actor stamping, column sync) live in the pure [lib/time-entries/writes.ts](lib/time-entries/writes.ts) factory.
- **Audit trail**: `time_entry.created_by` / `updated_by` record who performed a write (may differ from `user_id` when a privileged user edits someone else's entry). **Every write to `time_entry` goes through `timeEntryWrites`** (or the timer RPCs with `p_user_id`), which stamps `updated_by` (`created_by` too on insert). A trigger (`log_time_entry_change`) writes `time_entry_log` rows (action `create|update|soft_delete|restore|hard_delete`, `actor_id`, `owner_id`, field diffs in `changes`) for entries that are or were `finalized`/`parked`; running/paused churn and comment auto-saves are skipped, hard deletes by cron/`timer_reset` log a `NULL` (system) actor. Kept forever, no UI yet, service-role only.
- DB types are generated into `types/database/` and re-exported as `@/types/database`. Use `Database["public"]["Tables"]["time_entry"]["Row" | "Insert" | "Update"]`.
- `lib/supabase/pagination.ts` exists because Supabase caps rows per query at 1000 — use it for large result sets.

## monday.com integration

All monday API access goes through [lib/monday.ts](lib/monday.ts) (and `lib/monday/`), using `@mondaydotcomorg/api` `ApiClient` with token `MONDAY_API_TOKEN`. Key calls: `getConnectedBoards(boardIds)`, `getBoardTasks(boardId)` (paginates 500 items/page — watch the `complexity` budget in responses; mirrors items into `monday_item` via the `upsert_monday_items` RPC, which writes only changed rows), `isSubitemsBoard`, `findLinkedItems`, `getItemDetails`. Create clients only via `createMondayClient()` in [lib/monday/client.ts](lib/monday/client.ts), which pins every call to the single `MONDAY_API_VERSION` constant; never call `new ApiClient` directly.

**Column sync** ([lib/columnSync.ts](lib/columnSync.ts)) is the write-back path: after a time entry is finalized/updated/deleted it computes total time / per-role breakdown / remaining budget and writes them to configured monday board columns (config in the `board_config` / `column_sync_config` tables). Syncs can be queued (`queueItemSync` → `flushSyncQueue`) rather than run inline. For subitems, sync redirects to the parent item's columns.

**Webhooks** (`app/api/webhooks/monday/route.ts`): handles monday's `challenge` handshake, then a `switch` on event type (`create_pulse`, `update_name`, `move_pulse_into_group`, `move_pulse_into_board`, `delete_pulse`, `archive_pulse`, `restore_pulse`, `move_subitem`) to keep the local `monday_item` / `monday_group` mirror in sync. Data maintenance and time-entry re-pointing stay inline; the column syncs they imply (moves, trash, restore) are handed to Sentinel (`sentinel.observe(...)`) instead of running inline. **Known gap (see memory): group ops and moves to untracked boards fire no webhooks — the reconciliation cron is the backstop.**

**Cron routes** (auth: optional `Bearer ${CRON_SECRET}`, no user session):

- `/api/cron/sync-boards` — reconciles `monday_board` rows with the monday API and registers/reconciles webhooks (`?reconcile=true` prunes stale ones).
- `/api/cron/cleanup-soft-deletes` — hard-deletes time entries soft-deleted more than 7 days ago (`timeEntryWrites.purgeExpired`; no column sync, `remove` already queued it) and purges trashed monday items.
- `/api/cron/sentinel` — runs one Sentinel Valve cycle (respects a closed Valve). **Not scheduled by default** — a recurring ping would keep the Railway app from sleeping; use it for manual recovery.

There is no `vercel.json`; cron scheduling is configured on the deployment platform, not in-repo.

## Sentinel (deferred, deduplicated column syncs)

`lib/sentinel/` batches the column syncs triggered by **monday webhooks** (item moved / trashed / restored, subitem re-parented) via `sentinel.observe(...)`. Time-entry syncs stay live. Full reference (Pipe/Valve/Outlet, Redis keys, settings, kill switch): [lib/sentinel/CLAUDE.md](lib/sentinel/CLAUDE.md). **Before reverting Sentinel code, drain the queue in the admin Sentinel tab, or queued syncs are lost.**

## Client state (Zustand, not hooks)

State lives in `stores/*.ts` — Zustand stores that **replaced** an older top-level `hooks/` directory (now deleted; per-feature hooks that survive live co-located under `components/.../hooks/`). Stores don't auto-fetch; trigger fetches from `useEffect`. Shared browser HTTP uses `api` in `lib/api-client/`, which reads `useMondayStore.getState().sessionToken` and attaches the Bearer token. See [components/CLAUDE.md](components/CLAUDE.md#time-entry-writes-and-actions) for time-entry UI writes and [stores/CLAUDE.md](stores/CLAUDE.md) for the per-store reference.

Persisted stores use `skipHydration: true` + the `useHydration()` helper in [lib/store-utils.ts](lib/store-utils.ts) to avoid SSR hydration mismatches; `components/providers/StoreProvider.tsx` (in the root layout) drives rehydration.

## App surfaces

App-Router entry pages render into different monday widget contexts: `app/dashboards/` (main widget — a table/calendar view switcher over time entries, `userStore.dashboardViewMode`), `app/dashboards/analytics/abrechnung/` and `.../auswertung/` (budget reconciliation and per-user weekly-utilization dashboards; Auswertung is gated by `lib/permissions/routes.ts` — admin or the `analytics.auswertung` permission), `app/dashboards/layout.tsx` restores the last view (table/calendar/Abrechnung/Auswertung, `userStore.lastDashboardPath` resolved by `resolveStartPath` in `lib/dashboard-paths.ts`, falling back to `/dashboards` when not permitted) once per page load, only when the app opens on `/dashboards` or the legacy widget URL `/dashboards/timerView`; `app/dashboards/timerView/` (now just redirects client-side to `/dashboards`, kept for monday widget-context compatibility), `app/sidebar/itemView/` (per-item sidebar), and `app/admin/` (vertical tabs via `?tab=`: **Boards** — board/column-sync/budget/job/third-party config · **Rollen** · **Benutzer** — account users + `is_active` toggle (reporting/assignment filter, not access control) · **Berechtigungen** — permission grants · **Sentinel** — Valve switch/interval/queue status). `app/page.tsx` is intentionally empty. Components are organized as `components/ui/` (the in-house design system, barrel-exported from `components/index.ts`), `components/features/`, `components/admin/` (the `/admin` tabs), `components/dashboard/` (including `calendar/` and `analytics/`), `components/shared/`, `components/sidebar/`. Path aliases: `@/*` → repo root, `@api/*` → `app/api/*`.

## Styling

Mantine + custom SCSS. Global: `app/globals.scss`. fonts and the one legacy plain CSS file (`AdminPage.css`, global, used by the admin pages) live under `public/css/`; the bulk of component styling is CSS Modules centralized under `components/styles/` (one module per component at the same path, e.g. `components/styles/dashboard/calendar/TimeEntriesCalendar.module.css` for `components/dashboard/calendar/TimeEntriesCalendar.tsx`) — not co-located with the component file. The app mirrors monday's light/dark/black theme via the context, but a user's explicit theme choice (persisted in the DB) takes precedence over the platform theme — don't reintroduce auto-syncing the platform theme into `userStore` (it caused reversion loops).

## Environment variables

`.env.local` (remote dev) / `.env.production`. Note the Supabase keys use the **newer** naming in `.env.local`:

```
MONDAY_API_TOKEN                                  # monday GraphQL API
MONDAY_SIGNING_SECRET                             # verifies session-token JWTs
NEXT_PUBLIC_SUPABASE_URL
NEXT_SUPABASE_SECRET_KEY                          # service role (server)
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY      # anon (client)
REDIS_URL                                         # ioredis connection string
CRON_SECRET                                        # optional, gates /api/cron/*
SUPABASE_JWT_SIGNING_KEY                           # server-only: single private ES256 JWK (with d + kid) imported into Supabase JWT keys; mints Realtime tokens. Can also mint service_role tokens: never log or expose
SENTINEL_DISABLED                                  # "1" = Sentinel kill switch (intake syncs inline)
APP_ID, PORT (8301), NODE_ENV
```

(`.env.production` still lists the legacy `SUPABASE_SERVICE_ROLE_KEY` / `..._ANON_KEY` names — confirm which the deployment actually reads.)

## Gotchas

- TypeScript is **non-strict** (`strict: false`, `noImplicitAny: false`) and `any` is common — but `npm run build` still fails the build on type errors (`noEmitOnError`).
- The legacy SQLite mention in `README.md` is dead — storage is Supabase only.
- Since migration 054, `anon` has no grants in `public` and `authenticated` only has `SELECT` on `time_entry`, `monday_item` and `monday_group`. New tables and functions are not granted to `anon`/`authenticated` by default (only `service_role`). A table that browser Realtime must see needs that `SELECT` grant plus a `SELECT` policy `TO authenticated` (see migration 053: `time_entry` is account-scoped via `private.is_profile_in_jwt_account`). A channel that joined as anon keeps anon claims even after a JWT arrives; `subscribeResilient` recreates it.
- Supabase CLI 3.x does **not** wrap a migration file in a transaction. A multi-statement migration that must be atomic (or uses `LOCK TABLE`) needs its own `BEGIN; ... COMMIT;`.
- Never revoke the imported signing key without rotating to a new one first. If it leaks: import a new key as standby, rotate, revoke the old one, update the env var on every deployment.
- Soft-delete is a real workflow: a deleted entry stays in `time_entry` (with `deleted_at`) for 7 days before the cleanup cron hard-deletes it; the undo token restores it for 10 min. Don't assume a "deleted" entry is gone — filter on `deleted_at IS NULL`.
