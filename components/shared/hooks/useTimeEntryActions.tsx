"use client";

import { useCallback, useState } from "react";

import EditDraftEntryModal from "@/components/dashboard/EditDraftEntryModal";
import EditTimeEntryModal from "@/components/dashboard/EditTimeEntryModal";
import SaveTimerModal from "@/components/dashboard/SaveTimerModal";
import { ManualTimeEntryModal } from "@/components/timer/ManualTimeEntryModal";
import { isDraft } from "@/lib/time-entry-state";
import { startDayOf } from "@/lib/time/calculations";
import { ceilToMinute, formatTimeString, secondsToDuration, subtractSecondsFromTimeString } from "@/lib/utils";
import { useUserStore } from "@/stores/userStore";

import DeleteConfirmationDialog from "../time-entries/DeleteConfirmationDialog";
import { duplicatePrefill, type ManualEntryPrefill } from "../time-entries/duplicateEntry";
import { useTimeEntryCommands } from "./useTimeEntryCommands";

import type { TimeEntry } from "@/types/time-entry";

function draftInitialData(entry: TimeEntry) {
	const duration = ceilToMinute(entry.duration ?? 0);
	const endDay = entry.end_time ? new Date(entry.end_time) : undefined;
	const endTime = endDay && formatTimeString(endDay);
	const startTime = endTime ? subtractSecondsFromTimeString(endTime, duration) : entry.start_time ? formatTimeString(new Date(entry.start_time)) : undefined;
	return {
		entryId: entry.id,
		taskSelection: {
			boardId: entry.board_id || "",
			boardName: entry.board_name || "",
			itemId: entry.item_id || "",
			itemName: entry.item_name || "",
			parentItemId: entry.parent_item_id ?? undefined,
			parentItemName: entry.parent_item_name ?? undefined,
		},
		roleId: entry.role_id || "",
		roleName: entry.role_name || "",
		comment: entry.comment || "",
		date: endDay && startTime && endTime ? startDayOf(endDay, startTime, endTime) : entry.start_time ? new Date(entry.start_time) : new Date(),
		duration: secondsToDuration(duration),
		startTime,
		endTime,
	};
}

type DeleteRequest = { entry: TimeEntry } | { ids: string[]; onDone?: () => void };

export function useTimeEntryActions() {
	const commands = useTimeEntryCommands();
	const userId = useUserStore((state) => state.supabaseUser?.id);
	const [editing, edit] = useState<TimeEntry | null>(null);
	const [assigning, setAssigning] = useState<{ id: string; updatedAt: string; initialData: ReturnType<typeof draftInitialData> } | null>(null);
	const [deleting, setDeleting] = useState<DeleteRequest | null>(null);
	const [duplicating, setDuplicating] = useState<ManualEntryPrefill | null>(null);

	const assign = useCallback((entry: TimeEntry) => {
		setAssigning((current) => (current?.id === entry.id && current.updatedAt === entry.updated_at ? current : { id: entry.id, updatedAt: entry.updated_at, initialData: draftInitialData(entry) }));
	}, []);
	const duplicate = useCallback((entry: TimeEntry) => setDuplicating(duplicatePrefill(entry, new Date())), []);
	const remove = useCallback((entry: TimeEntry) => setDeleting({ entry }), []);
	const removeMany = useCallback((ids: string[], onDone?: () => void) => {
		if (ids.length > 0) setDeleting({ ids, onDone });
	}, []);

	const confirmDelete = async () => {
		if (!deleting) return;
		setDeleting(null);
		if ("entry" in deleting) {
			await commands.remove(deleting.entry);
		} else if ((await commands.removeMany(deleting.ids)).ok) {
			deleting.onDone?.();
		}
	};

	const owner = deleting && "entry" in deleting && deleting.entry.user_id !== userId ? deleting.entry.user_name || "Unbekannter Benutzer" : undefined;
	const closeEdit = () => edit(null);
	const dialogs = (
		<>
			{editing && (isDraft(editing) ? <EditDraftEntryModal show onClose={closeEdit} entry={editing} /> : <EditTimeEntryModal show onClose={closeEdit} entry={editing} />)}
			{assigning && <SaveTimerModal show onClose={() => setAssigning(null)} initialData={assigning.initialData} />}
			{duplicating && <ManualTimeEntryModal show onClose={() => setDuplicating(null)} prefill={duplicating} />}
			{deleting && <DeleteConfirmationDialog show onConfirm={confirmDelete} onCancel={() => setDeleting(null)} count={"ids" in deleting ? deleting.ids.length : 1} ownerName={owner} />}
		</>
	);

	return { edit, assign, duplicate, remove, removeMany, dialogs };
}
