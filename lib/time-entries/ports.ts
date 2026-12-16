import type { Database } from "@/types/database";

export type TimeEntryRow = Database["public"]["Tables"]["time_entry"]["Row"];
export type NewTimeEntryRow = Database["public"]["Tables"]["time_entry"]["Insert"];
export type TimeEntryUpdate = Database["public"]["Tables"]["time_entry"]["Update"];

export interface Dimensions {
	boardName?: string;
	itemName?: string;
	parentItemId?: string | null;
	parentItemName?: string;
}

export type Actor = {
	id: string;
	accountId: string;
	canManageOthers(): Promise<boolean>;
};

export interface CreateTimeEntryInput {
	userId: string;
	taskName?: string;
	comment?: string | null;
	boardId?: string | null;
	boardName?: string;
	itemId?: string | null;
	itemName?: string;
	parentItemId?: string | null;
	parentItemName?: string;
	roleId?: string | null;
	duration?: number;
	date?: string;
	startTime?: string;
	endTime?: string;
	asDraft?: boolean;
}

export type TimeEntryPatch = TimeEntryUpdate & {
	board_name?: string;
	item_name?: string;
	parent_item_id?: string | null;
	parent_item_name?: string;
	role_name?: string;
	task_name?: string;
};

export interface FinalizeTimerInput {
	entryId: string;
	taskName?: string;
	comment?: string | null;
	boardId?: string | null;
	boardName?: string;
	itemId?: string | null;
	itemName?: string;
	parentItemId?: string | null;
	parentItemName?: string;
	roleId?: string | null;
	duration?: number;
	startTime?: string;
	endTime?: string;
	asDraft?: boolean;
}

export interface TimeEntryRepository {
	findById(id: string): Promise<TimeEntryRow | null>;
	insert(row: NewTimeEntryRow, dims: Dimensions, actorId: string): Promise<TimeEntryRow>;
	update(id: string, fields: TimeEntryUpdate, dims: Dimensions, actorId: string): Promise<TimeEntryRow>;
	finalize(input: FinalizeTimerInput, actorId: string): Promise<TimeEntryRow>;
	softDelete(id: string, actorId: string): Promise<TimeEntryRow>;
	restore(id: string, actorId: string): Promise<TimeEntryRow>;
	targetProfile(id: string): Promise<{ accountId: string; active: boolean } | null>;
	/** Hard-deletes every entry soft-deleted before `cutoffIso`; returns how many were removed. */
	purgeDeletedBefore(cutoffIso: string): Promise<number>;
}

export interface ColumnSyncPort {
	syncNow(entries: TimeEntryRow[], actorId: string): void;
	queue(entries: TimeEntryRow[], actorId: string): void;
}

export interface TimeEntryWrites {
	create(actor: Actor, input: CreateTimeEntryInput): Promise<TimeEntryRow>;
	update(actor: Actor, id: string, patch: TimeEntryPatch, expectedUpdatedAt?: string): Promise<TimeEntryRow>;
	finalize(actor: Actor, input: FinalizeTimerInput): Promise<TimeEntryRow>;
	remove(actor: Actor, id: string): Promise<{ entry: TimeEntryRow; undoToken: string }>;
	restore(actor: Actor, id: string, undoToken: string): Promise<TimeEntryRow>;
	removeMany(actor: Actor, ids: string[]): Promise<{ deleted: number; failed: number; errors: string[] }>;
	/** Hard-deletes entries whose soft-delete is older than the 7-day retention; returns the count. */
	purgeExpired(): Promise<number>;
}
