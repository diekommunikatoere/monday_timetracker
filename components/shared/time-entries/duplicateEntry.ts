import { isDraft } from "@/lib/time-entry-state";

import { entryFormValues } from "./timeEntryCommands";

import type { TimeEntryFormValues } from "../hooks/useTimeEntryForm";
import type { TaskSelection } from "../TaskItemSelector";
import type { TimeEntry } from "@/types/time-entry";

/** Seed for `ManualTimeEntryModal`: form values plus the optional assignment and draft switch. */
export type ManualEntryPrefill = Omit<TimeEntryFormValues, "duration" | "comment"> & {
	duration?: string;
	comment?: string;
	taskSelection?: TaskSelection | null;
	roleId?: string;
	asDraft?: boolean;
};

/** The entry's board/item (and parent item) as a task-picker selection, or `null` when it has no item. */
export function entryTaskSelection(entry: TimeEntry): TaskSelection | null {
	if (!entry.item_id) return null;
	return {
		boardId: entry.board_id || "",
		boardName: entry.board_name || "",
		itemId: entry.item_id,
		itemName: entry.item_name || "",
		parentItemId: entry.parent_item_id ?? undefined,
		parentItemName: entry.parent_item_name ?? undefined,
	};
}

/**
 * Prefill for duplicating an entry as a new manual entry owned by the current user.
 *
 * Keeps the original's local start/end times, duration, task, role, comment and draft
 * state, but dates the copy `today`. A legacy overnight original keeps its times, so the
 * form shows the midnight error until the user adjusts them.
 *
 * @param entry - The entry to copy; any owner.
 * @param today - The copy's "Datum".
 */
export function duplicatePrefill(entry: TimeEntry, today: Date): Required<ManualEntryPrefill> {
	return {
		...entryFormValues(entry),
		date: today,
		taskSelection: entryTaskSelection(entry),
		roleId: entry.role_id || "",
		asDraft: isDraft(entry),
	};
}
