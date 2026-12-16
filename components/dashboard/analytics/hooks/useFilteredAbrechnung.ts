// components/dashboard/analytics/hooks/useFilteredAbrechnung.ts
"use client";

import { useMemo } from "react";

import { useAbrechnungStore } from "@/stores/abrechnungStore";

import { buildAbrechnungIndex, deriveAbrechnungRows, hasActiveAbrechnungFilters, type AbrechnungBoardOption, type AbrechnungOption } from "../abrechnungRows";

import type { AbrechnungTableRow } from "@/types/abrechnung";

/**
 * Return value of {@link useFilteredAbrechnung}: the visible table rows plus the
 * option lists and counters the Abrechnung toolbar needs.
 *
 * @property rows                - Flattened, filtered and sorted budget-item rows (fresh objects, never store references). See `deriveAbrechnungRows`.
 * @property boardOptions        - Budget boards for the Budget-Board `Select`; derived from the unfiltered `activeBoards`.
 * @property statusOptions       - Budget-item statuses for the "Budget-Status" `MultiSelect`.
 * @property linkedStatusOptions - Linked-item (job-board) statuses for the "Projekt-Status" `MultiSelect`.
 * @property hasActiveFilters    - Whether any toolbar filter is set.
 * @property matchCount          - Number of rows after filtering.
 */
export interface UseFilteredAbrechnungResult {
	rows: AbrechnungTableRow[];
	boardOptions: AbrechnungBoardOption[];
	statusOptions: AbrechnungOption[];
	linkedStatusOptions: AbrechnungOption[];
	hasActiveFilters: boolean;
	matchCount: number;
}

/**
 * Derives the Abrechnung active-view's visible rows from `useAbrechnungStore`'s
 * `activeBoards` + `filters`. A thin `useMemo` wrapper around the pure
 * `abrechnungRows` module (`buildAbrechnungIndex` once per fetch, `deriveAbrechnungRows`
 * per filter change), the same split as `useTimeEntryCommands` / `createTimeEntryCommands`.
 */
export function useFilteredAbrechnung(): UseFilteredAbrechnungResult {
	const activeBoards = useAbrechnungStore((state) => state.activeBoards);
	const filters = useAbrechnungStore((state) => state.filters);

	const index = useMemo(() => buildAbrechnungIndex(activeBoards), [activeBoards]);
	const rows = useMemo(() => deriveAbrechnungRows(index, activeBoards, filters), [index, activeBoards, filters]);

	return {
		rows,
		boardOptions: index.boardOptions,
		statusOptions: index.statusOptions,
		linkedStatusOptions: index.linkedStatusOptions,
		hasActiveFilters: hasActiveAbrechnungFilters(filters),
		matchCount: rows.length,
	};
}
