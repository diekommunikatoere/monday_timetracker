import { PERMISSIONS } from "@/lib/permissions/keys";

import { columnSyncPort } from "./column-sync-port";
import { supabaseTimeEntryRepository } from "./supabase-repository";
import { createTimeEntryWrites } from "./writes";

import type { Actor, ColumnSyncPort, CreateTimeEntryInput, Dimensions, FinalizeTimerInput, NewTimeEntryRow, TimeEntryPatch, TimeEntryRepository, TimeEntryRow, TimeEntryUpdate, TimeEntryWrites } from "./ports";
import type { Caller } from "@/lib/caller";

export type { Actor, ColumnSyncPort, CreateTimeEntryInput, Dimensions, FinalizeTimerInput, NewTimeEntryRow, TimeEntryPatch, TimeEntryRepository, TimeEntryRow, TimeEntryUpdate, TimeEntryWrites };

export const timeEntryWrites = createTimeEntryWrites({
	repository: supabaseTimeEntryRepository,
	sync: columnSyncPort,
});

export async function actorOf(caller: Caller): Promise<Actor> {
	const profile = await caller.profile();
	return {
		id: profile.id,
		accountId: caller.accountId,
		canManageOthers: () => caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES),
	};
}
