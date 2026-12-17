// components/dashboard/hooks/useLiveTimeEntries.ts
"use client";

import { useEffect, useRef } from "react";

import { subscribeResilient } from "@/lib/supabase/resilient-channel";
import { isDraft, isFinalized } from "@/lib/time-entry-state";
import { useEditPresenceStore } from "@/stores/editPresenceStore";
import { useTimeEntriesStore } from "@/stores/timeEntriesStore";
import { useUserStore } from "@/stores/userStore";

const DEBOUNCE_MS = 750;

function isListed(entry: { timer_state?: unknown } | null): boolean {
	return entry != null && (isFinalized(entry) || isDraft(entry));
}

/**
 * Keeps the dashboard's `timeEntriesStore` up to date via Supabase Realtime
 * (`postgres_changes` on `time_entry` filtered to the current user) and on
 * `visibilitychange` -> `visible`.
 *
 * Ignores `running`/`paused` timer churn and comment auto-saves. While a local
 * edit modal is open (`editPresenceStore.isLocalEditing`), refetches are
 * deferred (`pendingRef`) and collapsed into a single background refetch once
 * editing ends.
 */
export function useLiveTimeEntries() {
	const profileId = useUserStore((state) => state.supabaseUser?.id ?? null);
	const isLocalEditing = useEditPresenceStore((state) => state.isLocalEditing);

	const pendingRef = useRef(false);
	const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (!profileId) return;

		const clearDebounce = () => {
			if (debounceTimerRef.current) {
				clearTimeout(debounceTimerRef.current);
				debounceTimerRef.current = null;
			}
		};

		const triggerOrDefer = (immediate = false) => {
			if (useEditPresenceStore.getState().isLocalEditing) {
				clearDebounce();
				pendingRef.current = true;
				return;
			}

			clearDebounce();
			if (immediate) {
				pendingRef.current = false;
				void useTimeEntriesStore.getState().refetch(profileId);
				return;
			}

			debounceTimerRef.current = setTimeout(() => {
				debounceTimerRef.current = null;
				if (useEditPresenceStore.getState().isLocalEditing) {
					pendingRef.current = true;
					return;
				}
				pendingRef.current = false;
				void useTimeEntriesStore.getState().refetch(profileId);
			}, DEBOUNCE_MS);
		};

		const channel = subscribeResilient({
			topic: `dashboard-entries-${profileId}`,
			bind: (ch) => {
				ch.on(
					"postgres_changes",
					{
						event: "*",
						schema: "public",
						table: "time_entry",
						filter: `user_id=eq.${profileId}`,
					},
					(payload) => {
						if (!isListed(payload.new) && !isListed(payload.old)) {
							return;
						}
						triggerOrDefer(false);
					},
				);
			},
		});

		const handleVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				triggerOrDefer(true);
			}
		};

		document.addEventListener("visibilitychange", handleVisibilityChange);

		return () => {
			clearDebounce();
			document.removeEventListener("visibilitychange", handleVisibilityChange);
			channel.dispose();
		};
	}, [profileId]);

	// Flush deferred refetch once the local edit modal closes.
	useEffect(() => {
		if (isLocalEditing || !pendingRef.current || !profileId) return;
		pendingRef.current = false;
		// Skip if the modal's own save handler just kicked off a refetch in the same tick.
		if (useTimeEntriesStore.getState().refreshing) return;
		void useTimeEntriesStore.getState().refetch(profileId);
	}, [isLocalEditing, profileId]);
}
