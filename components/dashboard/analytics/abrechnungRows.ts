// components/dashboard/analytics/abrechnungRows.ts
//
// Pure derivation of the Abrechnung active-view rows from `activeBoards` + toolbar filters.
// `useFilteredAbrechnung` is the thin `useMemo` wrapper around this module — the same split
// as `useTimeEntryCommands` / `createTimeEntryCommands`.

import Fuse from "fuse.js";

import type { AbrechnungFilters } from "@/stores/abrechnungStore";
import type { AbrechnungBoard, AbrechnungTableRow } from "@/types/abrechnung";

/** Fuse only needs string fields; linked project/board names are flattened into one field each. */
interface SearchableBudgetItem {
	/** `${boardId}:${itemId}` — unique across all active boards. */
	key: string;
	name: string;
	/** Every linked Agentur-Projekt name, space-joined, so a project name surfaces its budget item. */
	linkedNames: string;
	/** Every linked project's current board name, space-joined. */
	linkedBoardNames: string;
	/** Every linked project's status text, space-joined and deduplicated, so a status label surfaces its budget item. */
	linkedStatuses: string;
	/** Every linked Fremdleistung's name, space-joined, so a Fremdleistung name surfaces the budget item that bills it. */
	thirdPartyNames: string;
}

/** One entry of a toolbar dropdown (`id` is the value, `name` the label). */
export interface AbrechnungOption {
	id: string;
	name: string;
}

/** A budget board present in `activeBoards`, for the toolbar's Budget-Board `Select`. */
export type AbrechnungBoardOption = AbrechnungOption;

/**
 * Everything derived from `activeBoards` alone, independent of the filters: rebuilt only
 * when the fetched data changes, not on every keystroke.
 *
 * Every option list is derived from the **unfiltered** boards, so picking a value doesn't
 * collapse its dropdown down to just that value.
 */
export interface AbrechnungIndex {
	/** Fuzzy index over budget item names plus their linked project/board/status/Fremdleistung names. */
	fuse: Fuse<SearchableBudgetItem>;
	/** Every budget board, alphabetically — the Budget-Board `Select` options. */
	boardOptions: AbrechnungBoardOption[];
	/** Every budget-item status, alphabetically — the "Budget-Status" `MultiSelect` options. */
	statusOptions: AbrechnungOption[];
	/** Every linked-item (job-board) status, alphabetically — the "Projekt-Status" `MultiSelect` options. A separate vocabulary from `statusOptions`. */
	linkedStatusOptions: AbrechnungOption[];
}

function sortByName<T extends { name: string }>(list: T[]): T[] {
	return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

function toOptions(texts: Iterable<string | null | undefined>): AbrechnungOption[] {
	const unique = new Set<string>();
	for (const text of texts) {
		if (text) unique.add(text);
	}
	return Array.from(unique)
		.sort()
		.map((text) => ({ id: text, name: text }));
}

/**
 * Builds the search index and dropdown options for `activeBoards`.
 *
 * The search mirrors `useFilteredTimeEntries`'s Fuse setup (`useTokenSearch`,
 * `tokenMatch: "all"`, `threshold: 0.3`, `ignoreLocation`, `minMatchCharLength: 2`), but
 * indexes a budget item's own name plus its linked Agentur-Projekt + board names, so
 * searching a project surfaces the budget item that bills it.
 */
export function buildAbrechnungIndex(activeBoards: AbrechnungBoard[]): AbrechnungIndex {
	const items = activeBoards.flatMap((board) => board.items.map((item) => ({ board, item })));

	const searchable: SearchableBudgetItem[] = items.map(({ board, item }) => ({
		key: `${board.boardId}:${item.id}`,
		name: item.name,
		linkedNames: item.linkedItems.map((li) => li.name).join(" "),
		linkedBoardNames: item.linkedItems.map((li) => li.board?.name ?? "").join(" "),
		linkedStatuses: Array.from(new Set(item.linkedItems.map((li) => li.status?.text).filter((text): text is string => !!text))).join(" "),
		thirdPartyNames: item.thirdPartyItems.map((tp) => tp.name).join(" "),
	}));

	return {
		fuse: new Fuse(searchable, {
			keys: ["name", "linkedNames", "linkedBoardNames", "linkedStatuses", "thirdPartyNames"],
			useTokenSearch: true,
			tokenMatch: "all",
			ignoreLocation: true,
			threshold: 0.3,
			minMatchCharLength: 2,
		}),
		boardOptions: sortByName(activeBoards.map((board) => ({ id: board.boardId, name: board.boardName }))),
		statusOptions: toOptions(items.map(({ item }) => item.status?.text)),
		linkedStatusOptions: toOptions(items.flatMap(({ item }) => item.linkedItems.map((li) => li.status?.text))),
	};
}

/** Whether any toolbar filter is set. Empty status arrays count as "no filter". */
export function hasActiveAbrechnungFilters(filters: AbrechnungFilters): boolean {
	return !!(filters.search.trim() || filters.boardId || filters.status.length > 0 || filters.linkedStatus.length > 0 || filters.startDate || filters.endDate || filters.utilizationMin !== null || filters.utilizationMax !== null);
}

/**
 * Flattens `activeBoards` to one row per budget item (see {@link AbrechnungTableRow}), applies
 * the toolbar filters and sorts the result. Never mutates its input — fresh objects throughout
 * (sorting the store's own arrays during render once mutated Zustand state).
 *
 * Order:
 * 1. With a Zeitraum (`startDate` or `endDate`), linked projects without time in that period
 *    are dropped, then budget items without time. This uses seconds, not cost (non-billable
 *    time costs 0 €), and also hides items that only have Fremdleistungen. The period itself
 *    is applied server-side (`lib/abrechnung.ts`), so `activeBoards` already holds its totals.
 * 2. Budget board.
 * 3. Budget status: any of the selected statuses.
 * 4. Project status: any remaining linked project has any of the selected statuses. The
 *    drill-down still lists every remaining linked project, so the row totals keep matching it.
 * 5. Search, then Auslastung.
 * 6. Sort by item name (board name as tie-break); linked projects and Fremdleistungen by name.
 */
export function deriveAbrechnungRows(index: AbrechnungIndex, activeBoards: AbrechnungBoard[], filters: AbrechnungFilters): AbrechnungTableRow[] {
	const hasPeriod = !!(filters.startDate || filters.endDate);
	const query = filters.search.trim();
	const matchedKeys = query.length > 0 ? new Set(index.fuse.search(query).map((hit) => hit.item.key)) : null;
	const hasUtilizationBound = filters.utilizationMin !== null || filters.utilizationMax !== null;

	const rows: AbrechnungTableRow[] = activeBoards.flatMap((board) =>
		board.items.map((item) => ({
			...item,
			linkedItems: sortByName(hasPeriod ? item.linkedItems.filter((li) => li.totalSeconds > 0) : item.linkedItems),
			thirdPartyItems: sortByName(item.thirdPartyItems),
			boardId: board.boardId,
			boardName: board.boardName,
		})),
	);

	return rows
		.filter((row) => {
			if (hasPeriod && row.totalSeconds === 0) return false;
			if (filters.boardId && row.boardId !== filters.boardId) return false;
			if (filters.status.length > 0 && !filters.status.includes(row.status?.text ?? "")) return false;
			if (filters.linkedStatus.length > 0 && !row.linkedItems.some((li) => filters.linkedStatus.includes(li.status?.text ?? ""))) return false;
			if (matchedKeys && !matchedKeys.has(`${row.boardId}:${row.id}`)) return false;
			if (hasUtilizationBound) {
				// "Budget fehlt" (utilizationPercent === null) is excluded whenever a bound is set —
				// there's no percentage to compare it against.
				if (row.utilizationPercent === null) return false;
				if (filters.utilizationMin !== null && row.utilizationPercent < filters.utilizationMin) return false;
				if (filters.utilizationMax !== null && row.utilizationPercent > filters.utilizationMax) return false;
			}
			return true;
		})
		.sort((a, b) => a.name.localeCompare(b.name) || a.boardName.localeCompare(b.boardName));
}
