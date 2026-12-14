import { upsertMondayBoard, upsertMondayItem } from "@/lib/database";
import { cacheHelper } from "@/lib/redis";
import { supabaseAdmin } from "@/lib/supabase/server";

import type { Dimensions, FinalizeTimerInput, NewTimeEntryRow, TimeEntryRepository, TimeEntryRow, TimeEntryUpdate } from "./ports";

export const supabaseTimeEntryRepository: TimeEntryRepository = {
	async findById(id: string): Promise<TimeEntryRow | null> {
		const { data, error } = await supabaseAdmin.from("time_entry").select("*").eq("id", id).maybeSingle();
		if (error) {
			if (error.code === "22P02") return null;
			throw error;
		}
		return data;
	},

	async insert(row: NewTimeEntryRow, dims: Dimensions, actorId: string): Promise<TimeEntryRow> {
		const cleanEntry: NewTimeEntryRow = { ...row };

		// For subitems, persist against the parent's board. Resolve this BEFORE any
		// monday_board upsert so a subitems board is never registered as a tracked
		// board (which would let it be fetched/flattened as a normal board).
		if (dims.parentItemId) {
			const { data: parentItem } = await supabaseAdmin.from("monday_item").select("board_id").eq("id", dims.parentItemId).single();
			if (parentItem?.board_id) {
				cleanEntry.board_id = parentItem.board_id;
			}
		}

		// UPSERT the board dimension only for top-level items. For a subitem, board_name
		// describes its (untracked) subitems board, and its parent board is already a
		// tracked board — registering the subitems board here is what corrupts sync.
		if (cleanEntry.board_id && dims.boardName && !dims.parentItemId) {
			await upsertMondayBoard(cleanEntry.board_id, dims.boardName);
		}

		if (cleanEntry.item_id && dims.itemName && cleanEntry.board_id) {
			await upsertMondayItem(cleanEntry.item_id, dims.itemName, cleanEntry.board_id, dims.parentItemId);
		}

		if (dims.parentItemId && dims.parentItemName && cleanEntry.board_id) {
			await upsertMondayItem(dims.parentItemId, dims.parentItemName, cleanEntry.board_id);
		}

		const { data, error } = await supabaseAdmin
			.from("time_entry")
			.insert({ ...cleanEntry, created_by: actorId, updated_by: actorId })
			.select()
			.single();

		if (error) {
			console.error("Error inserting time entry:", error);
			throw error;
		}

		return data;
	},

	async update(id: string, fields: TimeEntryUpdate, dims: Dimensions, actorId: string): Promise<TimeEntryRow> {
		const cleanUpdates: TimeEntryUpdate = { ...fields };

		// For subitems, persist against the parent's board. Resolve this BEFORE any
		// monday_board upsert so a subitems board is never registered as a tracked board.
		let resolvedParentItemId = dims.parentItemId;
		if (!resolvedParentItemId && cleanUpdates.item_id) {
			const { data: itemRecord } = await supabaseAdmin.from("monday_item").select("parent_item_id").eq("id", cleanUpdates.item_id).maybeSingle();
			resolvedParentItemId = itemRecord?.parent_item_id;
		}

		if (resolvedParentItemId) {
			const { data: parentItem } = await supabaseAdmin.from("monday_item").select("board_id").eq("id", resolvedParentItemId).single();
			if (parentItem?.board_id) {
				cleanUpdates.board_id = parentItem.board_id;
			}
		}

		if (cleanUpdates.board_id && dims.boardName && !resolvedParentItemId) {
			await upsertMondayBoard(cleanUpdates.board_id, dims.boardName);
		}

		let boardId = cleanUpdates.board_id;
		if (!boardId && ((cleanUpdates.item_id && dims.itemName) || (resolvedParentItemId && dims.parentItemName))) {
			const { data: current } = await supabaseAdmin.from("time_entry").select("board_id").eq("id", id).maybeSingle();
			boardId = current?.board_id ?? undefined;
		}

		if (cleanUpdates.item_id && dims.itemName && boardId) {
			await upsertMondayItem(cleanUpdates.item_id, dims.itemName, boardId, resolvedParentItemId);
		}

		if (resolvedParentItemId && dims.parentItemName && boardId) {
			await upsertMondayItem(resolvedParentItemId, dims.parentItemName, boardId);
		}

		const { data, error } = await supabaseAdmin
			.from("time_entry")
			.update({
				...cleanUpdates,
				updated_at: new Date().toISOString(),
				updated_by: actorId,
			})
			.eq("id", id)
			.select()
			.single();

		if (error) {
			console.error(`Error updating time entry ${id}:`, error);
			throw error;
		}

		return data;
	},

	async finalize(input: FinalizeTimerInput, actorId: string): Promise<TimeEntryRow> {
		// p_task_name is accepted for call-site parity; the RPC derives the name from monday_item.
		const finalTaskName = input.taskName && input.taskName.trim() ? input.taskName : "Unzugeordneter Zeiteintrag";

		const { data: entry, error } = await supabaseAdmin.rpc("timer_finalize", {
			p_user_id: actorId,
			p_entry_id: input.entryId,
			p_task_name: finalTaskName,
			p_comment: input.comment ?? undefined,
			p_board_id: input.boardId ?? undefined,
			p_board_name: input.boardName ?? undefined,
			p_item_id: input.itemId ?? undefined,
			p_item_name: input.itemName ?? undefined,
			p_parent_item_id: input.parentItemId ?? undefined,
			p_parent_item_name: input.parentItemName ?? undefined,
			p_role_id: input.roleId ?? undefined,
			p_duration: input.duration ?? undefined,
			p_start_time: input.startTime ?? undefined,
			p_end_time: input.endTime ?? undefined,
			p_keep_draft: input.asDraft ?? false,
		});

		if (error) {
			console.error("[TimeEntryRepository] Error finalizing via RPC:", error);
			throw error;
		}

		return entry;
	},

	async softDelete(id: string, actorId: string): Promise<TimeEntryRow> {
		const { data, error } = await supabaseAdmin
			.from("time_entry")
			.update({
				deleted_at: new Date().toISOString(),
				deleted_by: actorId,
				updated_by: actorId,
			})
			.eq("id", id)
			.select()
			.single();

		if (error) {
			throw error;
		}

		// Schedule hard delete in Redis (5 second TTL)
		const hardDeleteKey = `hard_delete:${id}`;
		await cacheHelper.set(
			hardDeleteKey,
			JSON.stringify({
				entryId: id,
				userId: actorId,
				itemId: data.item_id,
				boardId: data.board_id,
				deletedAt: data.deleted_at,
			}),
			5,
		);

		return data;
	},

	async restore(id: string, actorId: string): Promise<TimeEntryRow> {
		const { data, error } = await supabaseAdmin
			.from("time_entry")
			.update({
				deleted_at: null,
				deleted_by: null,
				updated_by: actorId,
			})
			.eq("id", id)
			.select()
			.single();

		if (error) {
			throw error;
		}

		// Cancel scheduled hard delete
		const hardDeleteKey = `hard_delete:${id}`;
		await cacheHelper.del(hardDeleteKey);

		return data;
	},

	async targetProfile(id: string): Promise<{ accountId: string; active: boolean } | null> {
		const { data, error } = await supabaseAdmin.from("user_profiles").select("monday_account_id, is_active").eq("id", id).maybeSingle();
		if (error) throw error;
		if (!data) return null;
		return {
			accountId: data.monday_account_id,
			active: data.is_active !== false,
		};
	},
};
