"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ErrorState, LoadingState } from "@/components";
import { useLiveTimeEntries } from "@/components/dashboard/hooks/useLiveTimeEntries";
import TimerDashboardHeader from "@/components/dashboard/TimerDashboardHeader";
import { isDashboardPath, isStartEntryPath, resolveStartPath } from "@/lib/dashboard-paths";
import { useMondayStore } from "@/stores/mondayStore";
import { useTimeEntriesStore } from "@/stores/timeEntriesStore";
import { useUserStore } from "@/stores/userStore";

/**
 * Set once the start-view restore has run in this page load. Module-level so it
 * survives the layout remounting on client navigation (e.g. back from `/admin`):
 * only the app start restores, a later visit to `/dashboards` never redirects.
 */
let startViewRestored = false;

/** Whether `userStore` has rehydrated from localStorage (`StoreProvider` triggers it after mount). */
function useUserStoreHydrated() {
	const [hydrated, setHydrated] = useState(() => useUserStore.persist?.hasHydrated() ?? false); // no `persist` API during SSR (no storage)

	useEffect(() => {
		const unsubscribe = useUserStore.persist.onFinishHydration(() => setHydrated(true));
		setHydrated(useUserStore.persist.hasHydrated());
		return unsubscribe;
	}, []);

	return hydrated;
}

/**
 * Restores the last dashboard view (`userStore.lastDashboardPath`) at app start
 * and records each dashboard view the user opens afterwards.
 *
 * The restore waits for the store's rehydration and the monday init (permissions
 * are needed to check access), and only redirects from a start entry (`/dashboards`
 * or the legacy widget URL `/dashboards/timerView`), so a direct link to another
 * view wins. Until it has run, the caller shows a loading state so
 * the table never flashes before the redirect.
 *
 * @returns `true` while the restore is pending or its redirect is in flight.
 */
function useRestoreLastView(pathname: string, ready: boolean) {
	const router = useRouter();
	const [restoreChecked, setRestoreChecked] = useState(startViewRestored);
	// The start entry a restore redirect left from; set until the pathname changes.
	const [redirectFrom, setRedirectFrom] = useState<string | null>(null);
	const redirecting = redirectFrom !== null;

	useEffect(() => {
		if (startViewRestored || !ready) return;
		startViewRestored = true;
		setRestoreChecked(true);
		// A failed init has no permissions to check; stay put and let the layout show the error.
		if (!isStartEntryPath(pathname) || useMondayStore.getState().error) return;

		const { lastDashboardPath, permissions, supabaseUser } = useUserStore.getState();
		const target = resolveStartPath(lastDashboardPath, { permissions, isAdmin: supabaseUser?.is_admin });
		if (target !== pathname) {
			setRedirectFrom(pathname);
			router.replace(target);
		}
	}, [ready, pathname, router]);

	// The redirect is done once we have left the start entry.
	useEffect(() => {
		if (redirectFrom !== null && pathname !== redirectFrom) setRedirectFrom(null);
	}, [redirectFrom, pathname]);

	// Record only after the restore read the saved value: persist writes on every
	// set, so recording earlier would overwrite it with `/dashboards`.
	useEffect(() => {
		if (!restoreChecked || redirecting || !isDashboardPath(pathname)) return;
		useUserStore.getState().setLastDashboardPath(pathname);
	}, [restoreChecked, redirecting, pathname]);

	return redirecting || (!restoreChecked && isStartEntryPath(pathname));
}

export default function DashboardsLayout(props: LayoutProps<"/dashboards">) {
	// Get user and time entries state
	const userId = useUserStore((state) => state.supabaseUser?.id);
	const { fetchTimeEntries } = useTimeEntriesStore();

	// Initialize Monday context (which sets up user authentication)
	const { initializeMondayContext, isLoading: mondayLoading, error: mondayError } = useMondayStore();

	// Initialize Monday context on mount
	useEffect(() => {
		initializeMondayContext().catch((err) => console.error("Error initializing Monday context:", err));
	}, [initializeMondayContext]);

	// Fetch time entries when userId is available
	useEffect(() => {
		if (userId) {
			fetchTimeEntries(userId);
		}
	}, [userId, fetchTimeEntries]);

	// Subscribe to live time_entry changes and visibility refreshes
	useLiveTimeEntries();

	// Restore the last view once the persisted store and the monday init (permissions) are ready.
	const pathname = usePathname();
	const storeHydrated = useUserStoreHydrated();
	const restoringView = useRestoreLastView(pathname, storeHydrated && !mondayLoading);

	// Show loading state while initializing or restoring the last view
	if (mondayLoading || restoringView) {
		return (
			<div id="dashboard-app">
				<TimerDashboardHeader />
				<LoadingState />
			</div>
		);
	}

	// Show error if Monday initialization failed
	if (mondayError) {
		return <ErrorState message={mondayError} />;
	}

	return (
		<div id="dashboard-app">
			<TimerDashboardHeader />
			{mondayError ? (
				<ErrorState message={mondayError} />
			) : mondayLoading ? (
				<LoadingState />
			) : (
				<div id="dashboard-content" style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", flexDirection: "column" }}>
					{props.children}
				</div>
			)}
		</div>
	);
}
