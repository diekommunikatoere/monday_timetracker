# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Scope: the `components/` directory — the React/UI layer. For app-wide architecture (auth, data layer, timer DB model, monday integration, Zustand stores) see the root [CLAUDE.md](../CLAUDE.md) and [stores/CLAUDE.md](../stores/CLAUDE.md). This file documents how the UI is organized and the conventions specific to it.

## Layout & responsibilities

- **`ui/`** — the in-house design system (buttons, forms, icons, inputs, layout, modals, tables, theme). Public ones are barrel-exported from [index.ts](index.ts); import them as `@/components`. Each sub-area pairs a component with a `types.ts`.
- **`ui/icons/`** — a single dynamic [Icon](ui/icons/Icon.tsx) resolver, not a registry of components. There are no raw SVG glyph components anymore — `<Icon name="..." />` renders a Google Material Symbols glyph via the `material-symbols` webfont's ligature substitution (`name` must be a valid Material Symbols name in `snake_case`, e.g. `"add"`, `"chevron_left"` — see the [catalog](https://fonts.google.com/icons)). No validation: an unrecognized `name` renders as literal text.
- **`shared/`** — surface-agnostic building blocks reused by dashboard *and* sidebar: the presentational `time-entries/` table + `columns/` cells + `TimeEntryTableConfigs` factories, form fields, the row menu, plus `hooks/` (`useTimeEntryForm`, `useTimeEntries`, `useModal`, `useTimeEntryPermissions`, `useRoles`) and `utils/` (`formatters`, `validators`, `themeBridge`).
- **`dashboard/`**, **`sidebar/`** — components for the two main monday widget surfaces. They compose `shared/` + `ui/` pieces (e.g. both feed column configs into the same `shared` `TimeEntryTable`). `dashboard/calendar/` and `dashboard/analytics/` hold the calendar view and the Abrechnung/Auswertung dashboards respectively — see root `CLAUDE.md`'s App surfaces.
- **`features/timer/`** — the live timer feature: `TimerProvider` → `TimerContext` → `useTimer` hook → `TimerContainer`/`TimerControls`/`TimerDisplay`/`TimerComment`.
- Top-level: `Logo`, `ManualTimeEntryButton`, `TaskItemSelector` (large monday item/subitem picker), `StoreProvider` (rehydrates persisted Zustand stores client-side), `ToastProvider`. **`components/Icon.tsx` is dead** — a leftover duplicate of `ui/icons/Icon.tsx` with the old SVG-registry implementation commented out inside it; the `@/components` barrel exports `Icon` from `ui/icons/Icon.tsx`, not this file.

## ⚠️ Active vs. dead code

Several `features/` subtrees are scaffolding that **nothing imports** — don't extend them or assume they're wired in. Verified by import graph:

- **Dead:** `features/admin/*`, `features/time-entries/*` (the components — only the CSS modules under `styles/features/time-entries/` are still referenced), and `features/dashboard/{DashboardGrid,DashboardHeader,DashboardLayout}`. The `features/dashboard/index.ts` barrel itself is **not** dead — it now re-exports only the live `DashboardMenuButton` (the rest were dropped from it).
- **Active timer path:** `app` → `features/timer/TimerProvider` and `features/dashboard/timer/TimerDashboardHeader`. `TimerDashboardHeader` is the real composition root — it pulls `TimerContainer`, `features/timer/ManualTimeEntryModal`, `dashboard/SaveTimerModal`, `dashboard/EmptyCommentConfirmationModal`, `Logo`, `ManualTimeEntryButton`, `DashboardMenuButton`, and `SegmentedControl` (the table/calendar view switcher — see `userStore.dashboardViewMode` in `stores/CLAUDE.md`).

There is a single `useTimer` hook, [features/timer/hooks/useTimer.ts](features/timer/hooks/useTimer.ts) (~600 lines: active-timer load, Supabase realtime sync, 1s tick, comment auto-save, all timer API calls) — the old dead stub that once lived at `shared/hooks/useTimer.ts` has been deleted.

Before building on any `features/*` component, grep for its importers first.

## Design-system conventions

- **Wrap Mantine, don't replace it.** Each `ui/` component spreads through to its Mantine counterpart and adds DS affordances. [Button](ui/buttons/Button.tsx) and `IconButton` share one `variant` set (`primary` default, `secondary`, `outline`, `ghost`, `destructive`), each resolved from `--theme--*` roles in the CSS module; `iconLeft`/`iconRight` map to Mantine's `leftSection`/`rightSection`. ([Mantine Documentation](https://mantine.dev/llms.txt))
- **Icons are rendered by string name**, not imported per-use: `<Icon name="play_arrow" />`. This is a font-ligature lookup against Google's Material Symbols webfont (the `material-symbols` package), not a component registry — `name` must be a valid Material Symbols name in `snake_case` (see the [catalog](https://fonts.google.com/icons)); there's no local icon set to extend. Unknown names render as literal text (no warning, no `null`). `weight`/`filled`/`opsz` map to the font's variable-axis `font-variation-settings`, not swapped assets.
- **Theme tokens** come in two layers, defined in [ui/theme/palette.ts](ui/theme/palette.ts) (ramp hexes, single source), [ui/theme/tokens.ts](ui/theme/tokens.ts) (Mantine `CSSVariablesResolver`) and [ui/theme/theme.ts](ui/theme/theme.ts) (Mantine theme, palettes generated from the same ramps). **`--color--*`** are primitives (ramps `primary`/`secondary`/`tertiary`/`success`/`error`, `50` lightest to `950` darkest, plus un-stepped brand constants and `white`/`black`); components never read them directly. **`--theme--*`** are shadcn-style semantic roles switched per scheme (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `success`, `warning`, `*-subtle`, `selected`, `border`, `input`, `ring`, `overlay`, `link`; surfaces pair with `-foreground`). Consume roles as `var(--theme--…)` plus `var(--font--…)`, `var(--border-radius--…)`, `var(--box-shadow--…)`, `var(--opacity--disabled)`. Derive hover/active states with `color-mix()` in the component CSS instead of adding tokens. Don't hardcode colors and don't use `--color--*` ramps in components: pick the role, or add one. Mantine's own `--mantine-color-*` semantic variables and its `red`/`yellow`/`green`/`gray`/`dark` palettes are bridged to the roles/ramps, so stock props like `c="dimmed"` or `<Alert color="yellow">` follow the theme. To read a token's value in JS use [shared/utils/themeBridge.ts](shared/utils/themeBridge.ts) (`getNumber`/`getColor`), which caches `getComputedStyle` reads.

## Storybook

Stories live in a separate mirrored tree under [../stories/components/](../stories/components/) (currently `stories/components/ui/**`), configured in [../.storybook/](../.storybook/) with `@storybook/nextjs-vite`, `@storybook/addon-docs`, and `@storybook/addon-a11y`. `.storybook/preview.tsx` wraps stories with `withAppProviders` (`MantineProvider` using `ui/theme/theme.ts` + `ui/theme/tokens.ts`, `Notifications`, light/dark toolbar switcher synced to `useUserStore`, and Monday Sidebar/Dashboard viewport presets), while `.storybook/main.ts` stubs `@/lib/monday-browser-sdk` so stores work outside the monday iframe. `.storybook` and `stories` are excluded from the root `tsconfig.json` (and typechecked via `.storybook/tsconfig.json`) so production builds stay isolated; verify story changes with `npm run build-storybook` alongside `npm run lint` and `npm run fmt:check`. Vitest (`@storybook/addon-vitest`) is planned next on top of the Vite setup.

## Styling

CSS lives in a **separate mirror tree** under [styles/](styles/) (`styles/ui/...`, `styles/features/...`), not co-located with components, as `.module.css`. Two import patterns coexist — match the file you're editing:

1. **Side-effect import + global class strings** (most of `ui/`): `import "@/components/styles/ui/buttons/Button.module.css";` then `className="button button--primary"`. The module's class names are global, not hashed.
2. **CSS-module object** (modals, feature/shared components): `import styles from "..."` then `className={styles.timeEntryTable}`.

## The table system

Time-entry tables are data-driven. The presentational [shared/time-entries/TimeEntryTable.tsx](shared/time-entries/TimeEntryTable.tsx) renders whatever `ColumnDef<TimeEntry>[]` it's given (it defines no columns itself); column sets come from `getDashboardColumns` / `getSidebarColumns` in `TimeEntryTableConfigs`, with cell renderers in `columns/`. It handles loading/error/empty states, draft-row highlight (`entry.timer_state !== "finalized"`), and select-all checkbox state. To change what a table shows, edit the config/columns, not the table. Note `duration` on a `TimeEntry` is in **seconds**; form hooks work in `"HH:MM"` local-time strings (see `useTimeEntryForm`). The `dashboard/analytics/` tables (`AbrechnungTable`, `AuswertungTable`) are separate components for non-`TimeEntry` row shapes, but follow the same `ColumnDef` convention from `ui/tables/types.ts`. The calendar view (`dashboard/calendar/TimeEntriesCalendar.tsx`) is unrelated to this system entirely — it renders `@mantine/schedule` events, not a `ColumnDef` table.

## State, data, and side effects

- Components **don't fetch** — they read Zustand stores (`@/stores/*`) and the `shared/hooks`. Kick off fetches from `useEffect`. See root CLAUDE.md for the store map.
- The timer subtree gets its state via React Context (`TimerProvider` exposes the `useTimer` result through `@/contexts/TimerContext`; consume with `useTimerContext`). This is the one place the app uses Context over Zustand for component state.
- **Permissions**: [useTimeEntryPermissions](shared/hooks/useTimeEntryPermissions.ts) grants edit/delete to the entry owner (`entry.user_id === currentUserId`, the internal Supabase id) **or** to users with `time_entries.manage_others` (via [useHasPermission](shared/hooks/useHasPermission.ts); monday admins implicitly); bulk-select stays owner-only. This only drives the UI — API routes re-check. Privileged users also get a [UserSelect](shared/UserSelect.tsx) in `ItemManualEntryModal` / `EditTimeEntryModal` (fed by `useAssignableUsers`).
- **Toasts**: `useToast().showToast(message, type?, duration?, action?)` from [ToastProvider](ToastProvider.tsx); types map to Mantine notification colors.

## Gotchas

- Add `"use client"` to any interactive component (hooks, event handlers, Mantine). `ui/icons/Icon.tsx` needs it too (it's a client component, unlike the old static SVGs it replaced).
- **All user-facing copy is German, by policy** (the app is for a German audience). Code, comments, JSDoc, and identifiers stay in English — only the displayed string *values* are German (e.g. `"Keine Zeiteinträge gefunden."`). There is intentionally **no i18n layer**: strings are hardcoded inline at their usage sites, so when adding UI, write German copy directly and match existing terminology/register (the codebase mixes formal *Sie* and neutral imperatives — prefer the neutral imperative for new copy unless the surrounding screen uses *Sie*).
- Several `index.ts` / `types/` files are deliberately empty placeholders (e.g. `components/types/ui.ts`) — cross-component types live in `@/types`, not here.
