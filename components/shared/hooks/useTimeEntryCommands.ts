"use client";

import { useMemo } from "react";

import { useToast } from "@/components/providers/ToastProvider";
import { api } from "@/lib/api-client";
import { useItemTimeEntriesStore } from "@/stores/itemTimeEntriesStore";
import { useTimeEntriesStore } from "@/stores/timeEntriesStore";

import { createTimeEntryCommands } from "../time-entries/timeEntryCommands";

function refreshLists() {
	void useTimeEntriesStore.getState().refetch();
	void useItemTimeEntriesStore.getState().refetch();
}

export function useTimeEntryCommands() {
	const { showToast } = useToast();
	return useMemo(() => createTimeEntryCommands({ api, notify: showToast, refreshLists }), [showToast]);
}
