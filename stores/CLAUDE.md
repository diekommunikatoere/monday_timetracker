# CLAUDE.md — `stores/`

Client state for the app, as **Zustand** stores. These replaced an older top-level `hooks/` directory (now deleted); per-feature hooks that remain live co-located under `components/.../hooks/`, not here.

## Boot sequence (read first)

`mondayStore` is the entry point. Each app surface calls `initializeMondayContext()` from a mount `useEffect` — `app/dashboards/layout.tsx` (shared by every `/dashboards/*` route: the main table/calendar view, `timerView`, and the analytics sub-routes), `app/sidebar/itemView/`, and `app/admin/page.tsx` / `app/admin/boards/[boardId]/`. That action:

1. fetches monday `context` + `sessionToken` in parallel via the monday SDK,
2. POSTs `/api/auth/monday-user` to find/create the Supabase user,
3. populates `userStore` (monday user, Supabase profile, theme),
4. installs a `monday.listen("context", …)` listener for live theme changes.

Until this resolves, `sessionToken` is `null` and **every other store's fetch is a no-op** (`api.hasSession()` guards the request). The shared API client reads the token from `mondayStore` when making each request.

## Shared conventions

- **Auth**: stores use `api` from `@/lib/api-client` for HTTP and `api.hasSession()` before fetching. The client attaches `Authorization: Bearer <token>` from `mondayStore`; the server verifies this JWT through `withCaller` (see root `CLAUDE.md`).
- **No auto-fetch**: stores never fetch on creation. Trigger `fetch*`/`load*` actions from a component `useEffect`.
- **Selectors**: select narrow slices — `useStore((s) => s.value)` — to avoid needless re-renders. For object/multi-field selections use `useShallow` (see `timerStore`'s selector hooks) or you'll get re-render loops.
- **User-facing strings are German** in the timer/entries stores (e.g. `"Unzugeordneter Zeiteintrag"`). Match that when adding messages.

## Persistence & SSR hydration

Three stores persist to `localStorage` via the `persist` middleware, each with `skipHydration: true`:

| Store | localStorage key | Persisted fields (`partialize`) |
|-------|------------------|----------------------------------|
| `userStore` | `user-store` | `theme`, `dashboardViewMode`, `lastDashboardPath` |
| `timerStore` | `timer-store` | `comment`, `entryId` |
| `timeEntriesStore` | `time-entries-store` | `pageSize` only |

`skipHydration` means they do **not** auto-rehydrate. [`components/providers/StoreProvider.tsx`](../components/providers/StoreProvider.tsx) (mounted in the root layout) calls `.persist.rehydrate()` on these three after client mount — this is what prevents Next.js hydration mismatches. In components that render persisted values, gate on `useHydration()` from [`lib/store-utils.ts`](../lib/store-utils.ts) until hydrated. If you add a new persisted store, add its `rehydrate()` call to `StoreProvider`.

## Store reference

| Store | Persist | Purpose / notes |
|-------|:------:|------|
| `mondayStore` | — | Monday SDK bootstrap. Owns `rawContext`, `sessionToken`, init/loading/error flags, theme listener. Source of the session token for every other store. Boot primes the Realtime token from `/api/auth/monday-user` (`realtime`, bounded to 3 s) and sets `realtimeReady` **before** `supabaseUser`; Realtime subscribers wait for it. `refreshSessionToken()` writes the non-reactive `latestSessionToken` (read via `getState()`, never a selector) so effects keyed on `sessionToken` never re-run; the api-client and `realtimeAuth` read `latestSessionToken ?? sessionToken`. |
| `userStore` | theme, dashboardViewMode, lastDashboardPath | Monday user + Supabase profile + `authenticated` + `permissions` (effective permission keys from `/api/auth/monday-user`, in-memory; read via `useHasPermission`). Holds `theme` (`MondayTheme`: black/light/dark) and computed `appTheme` (light/dark); exports `mapMondayThemeToAppTheme`. `setTheme` persists to DB via `POST /api/user/theme`. Also owns `dashboardViewMode` (`"table"` or `"calendar"`) driving the main dashboard's view switcher, and `lastDashboardPath` (a `DashboardPath` from `lib/dashboard-paths.ts`, set via `setLastDashboardPath`); both are persisted per device so `app/dashboards/layout.tsx` can restore the last view at app start. Note: at runtime the user fields are filled by `mondayStore`, not this store's own setters. |
| `timerStore` | comment, entryId | **Pure state container** for the 2-table model — `entryId`/`elapsedTime`/`startTime`/status (`idle`/`running`/`paused`)/comment/`_serverSync`. No `sessionId`/`draftId` (there's no `timer_session` table anymore — see root `CLAUDE.md`'s Timer architecture). Does no API calls; orchestration lives in [`components/timer/hooks/useTimer.ts`](../components/timer/hooks/useTimer.ts), including the debounced comment auto-save (`PATCH /api/timer/comment`) — there is no separate draft store. Exposes `useShallow` selector hooks: `useTimerSession`, `useTimerElapsed`, `useTimerComment`, `useTimerUIState`, `useTimerComputed`. Types from `@/types/timer.types`. |
| `timeEntriesStore` | pageSize | Bulk-loads the current user's finalized and parked entries for the dashboard. `fetchTimeEntries(userId)` loads `GET /api/time-entries`. Initial loads set `loading`; later fetches set `refreshing` before the first await. `refetch(userId?)` defaults to `_lastUserId` and does nothing if no user has been loaded. Filters and pagination are client-side (see [useFilteredTimeEntries](../components/dashboard/hooks/useFilteredTimeEntries.ts)). A monotonic request ID prevents older responses from overwriting newer ones. |
| `itemTimeEntriesStore` | — | Per-item (sidebar) entries across all users, with `byRole`/`byUser` aggregations and `filters` (date range, role, user). Splits initial `loading` vs background `refreshing` and uses a monotonic `_requestId` latest-wins guard, matching `timeEntriesStore`. `setFilters` auto-refetches. `GET /api/items/:itemId/time-entries`. |
| `editPresenceStore` | — | Account-scoped Supabase Realtime Presence (`entry-edits:${accountId}`, random per-iframe presence key) for soft entry-edit locks across dashboard, sidebar, and admin iframes. Tracks `{ entryId, profileId, name, claimedAt, lastActiveAt }`, throttles activity heartbeats (`TOUCH_THROTTLE_MS = 30s`), flips idle locks after `IDLE_AFTER_MS = 5m` via a 30s ticker, detects newer-claim takeovers (`takenOverBy`), and tracks `isLocalEditing` so live-refresh hooks defer refetches until open modals close. |
| `abrechnungStore` | — | Backs the Abrechnung (budget reconciliation) dashboard: `activeBoards` from `fetchActiveBudgetData` (`GET /api/analytics/abrechnung`, refetched when the server-side `startDate`/`endDate` filter changes), plus a lazily-fetched `archivePeriods` list and per-period `selectedArchive*` drill-down (`GET /api/analytics/abrechnung/archive/:boardId`). `search`/`boardId`/`status`/`linkedStatus`/`utilizationMin`/`utilizationMax` are pure client-side filters (`status`/`linkedStatus` are any-of arrays, empty = no filter; applied by `deriveAbrechnungRows` in `components/dashboard/analytics/abrechnungRows.ts` via `useFilteredAbrechnung`) and never refetch. A set date range also hides linked projects and budget items with 0 tracked seconds in it. A monotonic request-id guards `fetchActiveBudgetData` against out-of-order responses, same pattern as `timeEntriesStore`. |
| `auswertungStore` | — | Backs the Auswertung (per-user weekly utilization) dashboard: `rows` (`AuswertungUserRow[]`) from `fetchAuswertung` (`GET /api/analytics/auswertung`) for the selected ISO week. `goToCurrentWeek`/`goToWeekOf`/`stepWeek` change the week and refetch; `filters.search` and `filters.includeInactive` (default `false`) are pure client-side filters (see `useFilteredAuswertung`) and never refetch. Same out-of-order-response guard as `abrechnungStore`. |
| `modalStore` | — | Pure UI booleans: `showTimerSave`, `showEmptyCommentConfirmation` (+ open/close). |
