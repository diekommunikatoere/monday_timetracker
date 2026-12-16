"use client";

import { create } from "zustand";

import { ApiError, api } from "@/lib/api-client";
import { endOfDay, startOfDay } from "@/lib/time/calculations";

import type { AbrechnungBoard, ArchivedBudgetPeriod } from "@/types/abrechnung";

/**
 * Client-side filter state for the Abrechnung toolbar (`AbrechnungToolbar.tsx`).
 * Only applies to the **active** view — the Archiv section is intentionally never
 * filtered (see root `CLAUDE.md`'s Abrechnung notes / the feature plan).
 *
 * `search`/`boardId`/`status`/`linkedStatus`/`utilizationMin`/`utilizationMax` are pure
 * client-side filters, applied by `deriveAbrechnungRows` (`components/dashboard/analytics/abrechnungRows.ts`)
 * against the already-fetched `activeBoards`. `startDate`/`endDate`
 * are different: they narrow the *server-side* rollup (`Zeit`/`Agenturleistung`/`Verbleibend`/
 * `Auslastung`, not `Budget`), so changing either refetches `activeBoards` — see `setFilter`. A set
 * range also hides linked projects and budget items without time in it (client-side).
 */
export interface AbrechnungFilters {
	/** Free-text query, tokenized-fuzzy matched against budget item + linked project/board names. */
	search: string;
	/** Restrict to a single budget board by `boardId`. Client-side; never triggers a refetch. */
	boardId: string | null;
	/** Restrict to budget items whose status text is any of these. Empty = no filter. Client-side; never triggers a refetch. */
	status: string[];
	/** Restrict to budget items with ≥1 linked project whose status text is any of these — a separate vocabulary from `status` (job-board labels, not budget-board labels). Empty = no filter. Client-side; never triggers a refetch. */
	linkedStatus: string[];
	/** Inclusive rollup range start (local day, converted to an ISO instant on fetch). Triggers a refetch. */
	startDate: Date | null;
	/** Inclusive rollup range end (local day, through end-of-day). Triggers a refetch. */
	endDate: Date | null;
	/** Inclusive lower bound on `utilizationPercent`, in whole percent. `null` = unbounded. */
	utilizationMin: number | null;
	/** Inclusive upper bound on `utilizationPercent`, in whole percent. `null` = unbounded. */
	utilizationMax: number | null;
}

export const EMPTY_ABRECHNUNG_FILTERS: AbrechnungFilters = {
	search: "",
	boardId: null,
	status: [],
	linkedStatus: [],
	startDate: null,
	endDate: null,
	utilizationMin: null,
	utilizationMax: null,
};

/**
 * Data for the Abrechnung (budget rollup) view — `app/dashboards/analytics/abrechnung/page.tsx`.
 *
 * Modeled on `itemTimeEntriesStore`'s fetch-on-demand shape (see `stores/CLAUDE.md`): nothing
 * fetches on creation, and this store deliberately holds **three independent** pieces of state
 * so opening the page never eagerly fetches archived years:
 *
 * 1. `active*` — the current fiscal year's budget boards, fetched on page mount (and
 *    refetched whenever the toolbar's date range changes — see `filters`).
 * 2. `archivePeriods*` — the cheap "pick a year" list, fetched only when the Archiv
 *    accordion section is first expanded.
 * 3. `selectedArchive*` — one archived period's rolled-up budget items, fetched only
 *    once a year is picked from that list.
 */
export interface AbrechnungState {
	/** Current fiscal year's budget boards (usually just one, e.g. "Retainer"), each with its rolled-up items. */
	activeBoards: AbrechnungBoard[];
	activeLoading: boolean;
	activeError: string | null;

	/** Active-view toolbar filters (search/date range/utilization). See {@link AbrechnungFilters}. */
	filters: AbrechnungFilters;

	/** Cheap "pick a year" list of archived periods; not fetched until `fetchArchivePeriods` is called. */
	archivePeriods: ArchivedBudgetPeriod[];
	archivePeriodsLoading: boolean;
	archivePeriodsError: string | null;
	/** Guards against refetching the period list every time the Archiv section is re-expanded. */
	archivePeriodsFetched: boolean;

	/** The archived period currently selected from `archivePeriods` (its `boardId`), or `null`. */
	selectedArchiveBoardId: string | null;
	/** Rolled-up budget boards for `selectedArchiveBoardId`. */
	selectedArchiveBoards: AbrechnungBoard[];
	selectedArchiveLoading: boolean;
	selectedArchiveError: string | null;

	/**
	 * Internal: monotonic counter guarding `fetchActiveBudgetData` against out-of-order
	 * responses — the same latest-wins pattern as `timeEntriesStore`. Necessary here because
	 * a date-range change now re-triggers this fetch, so a slow earlier response must not
	 * clobber a newer one.
	 */
	_activeRequestId: number;

	/** Budget item ids (`boardId:itemId`) with an in-flight per-row refresh — see `refreshBudgetItem`. Drives the row's loading spinner in `AbrechnungTable`. */
	refreshingItemIds: Set<string>;

	/**
	 * `GET /api/analytics/abrechnung` — the active view. Call from the page's mount `useEffect`.
	 * @param forceRefresh - Adds `?refresh=1`, bypassing `getBudgetBoardItems`'s monday-layer
	 *   cache — the toolbar's "Aktualisieren" button.
	 */
	fetchActiveBudgetData: (forceRefresh?: boolean) => Promise<void>;
	/**
	 * Merge a partial filter update. Changing `startDate`/`endDate` re-runs
	 * `fetchActiveBudgetData` (they change what the server returns); `search`/
	 * `utilizationMin`/`utilizationMax` are purely client-side and never refetch.
	 */
	setFilter: (partial: Partial<AbrechnungFilters>) => void;
	/** Clear all active-view filters (refetches if a date range was set). */
	resetFilters: () => void;
	/** `GET /api/analytics/abrechnung/archive` — the year picker. Call when the Archiv section first expands. */
	fetchArchivePeriods: () => Promise<void>;
	/** `GET /api/analytics/abrechnung/archive/:boardId` — one archived period's rolled-up data. */
	selectArchivePeriod: (boardId: string) => Promise<void>;
	/** Clears the currently-selected archived period (e.g. when collapsing back to the year list). */
	clearArchiveSelection: () => void;
	/**
	 * `GET /api/analytics/abrechnung/item` — refreshes one budget item in place, patching it
	 * into `activeBoards` immutably without touching the rest of the board/report. Independent
	 * of `_activeRequestId`: a per-item patch can't be made stale by a concurrent full refetch
	 * the way two full-board responses can race each other.
	 */
	refreshBudgetItem: (boardId: string, itemId: string) => Promise<void>;
}

export const useAbrechnungStore = create<AbrechnungState>()((set, get) => ({
	activeBoards: [],
	activeLoading: false,
	activeError: null,

	filters: EMPTY_ABRECHNUNG_FILTERS,

	archivePeriods: [],
	archivePeriodsLoading: false,
	archivePeriodsError: null,
	archivePeriodsFetched: false,

	selectedArchiveBoardId: null,
	selectedArchiveBoards: [],
	selectedArchiveLoading: false,
	selectedArchiveError: null,

	_activeRequestId: 0,

	refreshingItemIds: new Set(),

	fetchActiveBudgetData: async (forceRefresh = false) => {
		if (!api.hasSession()) return;

		const requestId = get()._activeRequestId + 1;
		set({ activeLoading: true, activeError: null, _activeRequestId: requestId });

		try {
			const { startDate, endDate } = get().filters;
			const params = new URLSearchParams();
			if (startDate) params.set("from", startOfDay(startDate).toISOString());
			if (endDate) params.set("to", endOfDay(endDate).toISOString());
			if (forceRefresh) params.set("refresh", "1");
			const query = params.toString();

			const data = await api.get<{ boards?: AbrechnungBoard[] }>(`/api/analytics/abrechnung${query ? `?${query}` : ""}`);

			// A newer request started after this one — discard this response so rapid
			// filter changes can't resolve out of order.
			if (get()._activeRequestId !== requestId) return;

			set({ activeBoards: data.boards || [], activeLoading: false });
		} catch (err) {
			if (get()._activeRequestId !== requestId) return;

			set({
				activeError: err instanceof ApiError ? "Abrechnungsdaten konnten nicht geladen werden" : err instanceof Error ? err.message : "Unbekannter Fehler",
				activeLoading: false,
			});
		}
	},

	setFilter: (partial: Partial<AbrechnungFilters>) => {
		const prev = get().filters;
		const next = { ...prev, ...partial };
		set({ filters: next });

		const rangeChanged = partial.startDate !== undefined && partial.startDate?.getTime() !== prev.startDate?.getTime();
		const rangeEndChanged = partial.endDate !== undefined && partial.endDate?.getTime() !== prev.endDate?.getTime();
		if (rangeChanged || rangeEndChanged) {
			get().fetchActiveBudgetData();
		}
	},

	resetFilters: () => {
		const hadRange = !!(get().filters.startDate || get().filters.endDate);
		set({ filters: EMPTY_ABRECHNUNG_FILTERS });
		if (hadRange) {
			get().fetchActiveBudgetData();
		}
	},

	fetchArchivePeriods: async () => {
		if (get().archivePeriodsFetched) return;

		if (!api.hasSession()) return;

		set({ archivePeriodsLoading: true, archivePeriodsError: null });
		try {
			const data = await api.get<{ periods?: ArchivedBudgetPeriod[] }>("/api/analytics/abrechnung/archive");
			set({ archivePeriods: data.periods || [], archivePeriodsLoading: false, archivePeriodsFetched: true });
		} catch (err) {
			set({
				archivePeriodsError: err instanceof ApiError ? "Archiv-Zeiträume konnten nicht geladen werden" : err instanceof Error ? err.message : "Unbekannter Fehler",
				archivePeriodsLoading: false,
			});
		}
	},

	selectArchivePeriod: async (boardId: string) => {
		if (!api.hasSession()) return;

		set({ selectedArchiveBoardId: boardId, selectedArchiveLoading: true, selectedArchiveError: null, selectedArchiveBoards: [] });
		try {
			const data = await api.get<{ boards?: AbrechnungBoard[] }>(`/api/analytics/abrechnung/archive/${boardId}`);
			set({ selectedArchiveBoards: data.boards || [], selectedArchiveLoading: false });
		} catch (err) {
			set({
				selectedArchiveError: err instanceof ApiError ? "Archiv-Zeitraum konnte nicht geladen werden" : err instanceof Error ? err.message : "Unbekannter Fehler",
				selectedArchiveLoading: false,
			});
		}
	},

	clearArchiveSelection: () => {
		set({ selectedArchiveBoardId: null, selectedArchiveBoards: [], selectedArchiveError: null });
	},

	refreshBudgetItem: async (boardId: string, itemId: string) => {
		if (!api.hasSession()) return;

		const key = `${boardId}:${itemId}`;
		set((state) => ({ refreshingItemIds: new Set(state.refreshingItemIds).add(key) }));

		try {
			const { startDate, endDate } = get().filters;
			const params = new URLSearchParams({ boardId, itemId });
			if (startDate) params.set("from", startOfDay(startDate).toISOString());
			if (endDate) params.set("to", endOfDay(endDate).toISOString());

			const data = await api.get<{ item: AbrechnungBoard["items"][number] }>(`/api/analytics/abrechnung/item?${params.toString()}`);
			const refreshedItem = data.item;

			// Patch just this item into activeBoards, immutably — a full-board refetch
			// would clobber concurrent edits elsewhere, and is what this button exists
			// to avoid paying for.
			set((state) => ({
				activeBoards: state.activeBoards.map((board) => (board.boardId !== boardId ? board : { ...board, items: board.items.map((item) => (item.id !== itemId ? item : refreshedItem)) })),
			}));
		} catch (err) {
			const error = err instanceof ApiError ? "Budget-Item konnte nicht aktualisiert werden" : err;
			console.error(`[abrechnungStore] Failed to refresh budget item ${itemId} on board ${boardId}:`, error);
		} finally {
			set((state) => {
				const next = new Set(state.refreshingItemIds);
				next.delete(key);
				return { refreshingItemIds: next };
			});
		}
	},
}));
