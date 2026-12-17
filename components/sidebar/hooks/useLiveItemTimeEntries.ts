// components/sidebar/hooks/useLiveItemTimeEntries.ts
"use client";

import { useEffect, useRef } from "react";

import { subscribeResilient } from "@/lib/supabase/resilient-channel";
import { isDraft, isFinalized } from "@/lib/time-entry-state";
import { useEditPresenceStore } from "@/stores/editPresenceStore";
import { useItemTimeEntriesStore } from "@/stores/itemTimeEntriesStore";
import { useMondayStore } from "@/stores/mondayStore";

const DEBOUNCE_MS = 750;

function isListed(entry: { timer_state?: unknown } | null): boolean {
	return entry != null && (isFinalized(entry) || isDraft(entry));
}

/**
 * Keeps the sidebar's `itemTimeEntriesStore` up to date via Supabase Realtime
 * (`postgres_changes` on `time_entry` for `item_id=eq.${itemId}`) and on
 * `visibilitychange` -> `visible`. Entries on the item's subitems are not
 * filterable here (`time_entry` has no parent column), so they arrive only on a
 * refetch or `visibilitychange`.
 *
 * Defers refetches while a local modal is open (`editPresenceStore.isLocalEditing`)
 * and runs one background refetch once the edit ends.
 */
export function useLiveItemTimeEntries(itemId: string | null | undefined) {
	const isLocalEditing = useEditPresenceStore((state) => state.isLocalEditing);
	// A channel's join reads the Realtime token synchronously: wait for the boot prime.
	const realtimeReady = useMondayStore((state) => state.realtimeReady);

	const pendingRef = useRef(false);
	const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (!itemId || !realtimeReady) return;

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
				void useItemTimeEntriesStore.getState().refetch();
				return;
			}

			debounceTimerRef.current = setTimeout(() => {
				debounceTimerRef.current = null;
				if (useEditPresenceStore.getState().isLocalEditing) {
					pendingRef.current = true;
					return;
				}
				pendingRef.current = false;
				void useItemTimeEntriesStore.getState().refetch();
			}, DEBOUNCE_MS);
		};

		const handleChange = (payload: { new: unknown; old: unknown }) => {
			if (!isListed(payload.new) && !isListed(payload.old)) {
				return;
			}
			triggerOrDefer(false);
		};

		const channel = subscribeResilient({
			topic: `sidebar-item-entries-${itemId}`,
			bind: (ch) => {
				ch.on(
					"postgres_changes",
					{
						event: "*",
						schema: "public",
						table: "time_entry",
						filter: `item_id=eq.${itemId}`,
					},
					handleChange,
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
	}, [itemId, realtimeReady]);

	useEffect(() => {
		if (isLocalEditing || !pendingRef.current || !itemId) return;
		pendingRef.current = false;
		if (useItemTimeEntriesStore.getState().refreshing) return;
		void useItemTimeEntriesStore.getState().refetch();
	}, [isLocalEditing, itemId]);
}
