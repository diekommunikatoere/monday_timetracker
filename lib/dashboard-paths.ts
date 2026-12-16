// lib/dashboard-paths.ts
// The dashboard views a user can land on at app start, and the rule that
// picks the start view from the last one saved on this device. Pure and
// isomorphic; the restore itself happens in `app/dashboards/layout.tsx`.

import { canAccessRoute, type RouteUser } from "./permissions/routes";

/** Dashboard views remembered as the last view (table and calendar share `/dashboards`; `userStore.dashboardViewMode` picks between them). */
export const DASHBOARD_PATHS = ["/dashboards", "/dashboards/analytics/abrechnung", "/dashboards/analytics/auswertung"] as const;

export type DashboardPath = (typeof DASHBOARD_PATHS)[number];

/**
 * Paths the app can be opened on that count as "the app start", from which the
 * last view is restored. `/dashboards/timerView` is a legacy monday widget URL
 * that only redirects to `/dashboards`; any other view opened directly wins.
 */
const START_ENTRY_PATHS: readonly string[] = ["/dashboards", "/dashboards/timerView"];

/** Whether `pathname` is a start entry (see `START_ENTRY_PATHS`) from which the last view is restored. */
export function isStartEntryPath(pathname: string): boolean {
	return START_ENTRY_PATHS.includes(pathname);
}

/** Whether `value` is one of {@link DASHBOARD_PATHS}. */
export function isDashboardPath(value: unknown): value is DashboardPath {
	return typeof value === "string" && (DASHBOARD_PATHS as readonly string[]).includes(value);
}

/**
 * The view to open at app start. `saved` is the persisted last view and may be
 * anything (stale or tampered localStorage). An unknown value, or a view that
 * `canAccessRoute` forbids for `user` (e.g. Auswertung after a revoked grant),
 * falls back to `/dashboards`.
 */
export function resolveStartPath(saved: unknown, user: RouteUser): DashboardPath {
	if (isDashboardPath(saved) && canAccessRoute(saved, user)) return saved;
	return "/dashboards";
}
