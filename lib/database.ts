// lib/database.ts
// Core data-access layer for time-entry reads/cleanup and the
// monday.com dimension tables (monday_board, monday_item).
// Time-entry writes (create, update, finalize, soft-delete, restore) live in
// `lib/time-entries/`.
//
// Architecture notes:
//   - All DB access uses `supabaseAdmin` (service-role key, RLS-bypassing).
//     Never import this module into client code.
//   - Time math and timer lifecycle (start, pause, resume, park, finalize, reset)
//     execute in the atomic `timer_*` Postgres RPC functions defined in
//     `025_timer_functions.sql`. TypeScript only drives the control flow.

import { supabaseAdmin } from "@/lib/supabase/server";
import { TimeEntry as FrontendTimeEntry } from "@/types/time-entry";

import { fetchAllWithKeyset } from "./supabase/pagination";

import type { Database } from "@/types/database";

/** Raw `time_entry` table row from the generated DB types. */
type TimeEntry = Database["public"]["Tables"]["time_entry"]["Row"];
/** {@link FrontendTimeEntry} alias — the flattened, display-ready shape returned by read RPCs. */
type TimeEntryWithRole = FrontendTimeEntry;

// ============================================
// Dimension Management Helpers
// ============================================

/**
 * Upsert a monday board into the `monday_board` dimension table.
 *
 * Only call this for **top-level** (non-subitems) boards. Subitems boards must
 * never be registered here because they would then be fetched as tracked boards
 * by the sync logic. `insert` / `update` in `lib/time-entries/supabase-repository.ts`
 * enforce this guard by checking `parent_item_id` before calling.
 *
 * @param id          - The monday board ID string.
 * @param name        - Display name for the board.
 * @param workspaceId - Optional monday workspace ID; omitted keys are left untouched on conflict.
 */
export async function upsertMondayBoard(id: string, name: string, workspaceId?: string | null) {
	if (!id || !name) return;

	const payload: { id: string; name: string; updated_at: string; workspace_id?: string | null } = { id, name, updated_at: new Date().toISOString() };
	if (workspaceId !== undefined) {
		payload.workspace_id = workspaceId;
	}

	const { error } = await supabaseAdmin.from("monday_board").upsert(payload, { onConflict: "id" });

	if (error) {
		console.error(`Error upserting monday_board ${id}:`, error);
	}
}

/**
 * Fetch the task list for a board from the local DB mirror.
 *
 * Gated on `board_config.settings.board_selectable`: boards default to **not**
 * selectable (opt-in — absent key or `false` both count as off) and this throws
 * a `BOARD_NOT_SELECTABLE` sentinel error when the board isn't opted in. Callers
 * must handle that sentinel explicitly rather than letting it fall through to a
 * generic error path — see `app/api/tasks/route.ts`, which turns it into an
 * empty task list instead of falling back to the monday API (that fallback is
 * exactly what this gate is meant to prevent). This is independent of
 * `board_config.sync_enabled`, which still solely controls column write-back.
 *
 * Returns items and subitems from the `view_monday_tasks` view, filtered to:
 * - Groups with `sync_enabled = true` (disabled groups are excluded).
 * - `is_active = true` items (soft-deleted / archived items are excluded).
 *
 * Uses a **two-step approach** to avoid a Supabase PostgREST FK join issue:
 * 1. Fetch all `monday_group` rows for the board, ordered by `position`.
 * 2. Paginate `view_monday_tasks` with keyset pagination (1 000 rows/batch)
 *    then filter in memory by `board_id`, `is_active`, and `group_id`.
 *
 * Result shape is formatted for the frontend task-picker, including nested
 * `group` and `parent_item` objects.
 *
 * @param boardId - The monday board ID to query.
 * @returns Array of task objects with `id`, `name`, `group`, and `parent_item`.
 * @throws Error("BOARD_NOT_SELECTABLE") if the board isn't opted into the task picker.
 */
export async function getTasksFromDB(boardId: string) {
	const { data: config, error: configError } = await supabaseAdmin
		.from("board_config")
		.select("board_id, settings")
		.eq("board_id", boardId) // was .eq("id", boardId) — id is a uuid PK
		.maybeSingle(); // was .single() — PGRST116 on 0 rows

	if (configError) {
		console.error(`Error fetching board config for board ${boardId}:`, configError);
		throw configError; // genuine DB fault → API fallback is still correct
	}

	if ((config?.settings as any)?.board_selectable !== true) {
		console.warn(`[getTasksFromDB] Board ${boardId} is not selectable`);
		throw new Error("BOARD_NOT_SELECTABLE");
	}

	console.log(`[getTasksFromDB] Fetching tasks for board ${boardId}`);
	// Step 1: Get all synced groups for this board, ordered by their board position
	const { data: allGroups, error: groupsError } = await supabaseAdmin.from("monday_group").select("id, title, position, color, sync_enabled").eq("board_id", boardId).order("position", { ascending: true });

	if (groupsError) {
		console.error(`Error fetching groups for board ${boardId}:`, groupsError);
		throw groupsError;
	}

	const syncedGroups = allGroups?.filter((g) => g.sync_enabled) || [];
	console.log(`[getTasksFromDB] Found ${allGroups?.length || 0} groups total, ${syncedGroups.length} are sync_enabled`);

	if (syncedGroups.length === 0 && (allGroups?.length || 0) > 0) {
		console.warn(`[getTasksFromDB] All groups are currently disabled for sync on board ${boardId}`);
	}

	if (syncedGroups.length === 0) {
		// No synced groups means no tasks
		return [];
	}

	const syncedGroupIds = syncedGroups.map((g) => g.id);
	const groupInfoMap = new Map(syncedGroups.map((g) => [g.id, { title: g.title, position: g.position, color: g.color }]));

	// Step 2: Get all active items (parents and subitems) from synced groups using the view
	// First, let's see how many items are in the board total vs synced
	const { count: totalBoardItems } = await supabaseAdmin.from("view_monday_tasks").select("*", { count: "exact", head: true }).eq("board_id", boardId);
	const { count: activeBoardItems } = await supabaseAdmin.from("view_monday_tasks").select("*", { count: "exact", head: true }).eq("board_id", boardId).eq("is_active", true);

	console.log(`[getTasksFromDB] Board ${boardId} total items (from view): ${totalBoardItems}, active items: ${activeBoardItems}`);

	// Step 3: Fetch the items with group filtering using pagination for large boards
	// Use keyset pagination on the unique 'id' column (non-unique cursors like
	// 'name' skip rows at batch boundaries) and scope to the board server-side.
	// Note: We still select is_active and group_id for in-memory filtering.
	const result = await fetchAllWithKeyset(supabaseAdmin, "view_monday_tasks", "id", "id, name, parent_item_id, parent_item_name, group_id, board_id, is_active", { batchSize: 1000, eq: { board_id: boardId } });

	if (!result.success) {
		console.error(`Error fetching items from DB for board ${boardId}:`, result.error);
		throw new Error(result.error || "Failed to fetch tasks");
	}

	// Apply remaining filters in memory (is_active, group_id); board_id is scoped server-side
	type ViewMondayTask = {
		board_id: string | null;
		group_id: string | null;
		id: string | null;
		is_active: boolean | null;
		name: string | null;
		parent_item_id: string | null;
		parent_item_name: string | null;
		updated_at: string | null;
	};

	const items = result.data.filter((item: ViewMondayTask) => item.is_active === true && syncedGroupIds.includes(item.group_id!)) as ViewMondayTask[];

	if (items.length === 0) {
		console.log(`[getTasksFromDB] No items found matching sync criteria for board ${boardId}`);
		return [];
	}

	console.log(`[getTasksFromDB] Fetched ${items.length} items for board ${boardId} from synced groups (${result.batches} batches)`);

	// Format for the frontend
	return items.map((item) => ({
		id: item.id,
		name: item.name,
		group: {
			id: item.group_id,
			title: groupInfoMap.get(item.group_id)?.title || "Unknown Group",
			color: groupInfoMap.get(item.group_id)?.color || null,
			position: groupInfoMap.get(item.group_id)?.position || null,
		},
		parent_item: item.parent_item_id
			? {
					id: item.parent_item_id,
					name: item.parent_item_name || "Parent Item",
				}
			: null,
	}));
}

/**
 * Upsert a monday item (task or subitem) into the `monday_item` dimension table.
 *
 * **Optimisation**: `group_id` is only written when supplied — passing `null`
 * here will NOT clear an existing `group_id`. This prevents manual time entries
 * (which carry no group info) from wiping the group association set during a
 * full board sync.
 *
 * For subitems, pass the parent's tracked `boardId` (not the subitems board).
 * The subitems board must never appear in `monday_board`; see {@link upsertMondayBoard}.
 *
 * @param id           - The monday item ID string.
 * @param name         - Display name of the item.
 * @param boardId      - The tracked (parent) board ID this item belongs to.
 * @param parentItemId - Parent item ID if this is a subitem; omit for top-level items.
 * @param groupId      - Group ID within the board; omitted rather than nulled when absent.
 */
export async function upsertMondayItem(id: string, name: string, boardId: string, parentItemId?: string | null, groupId?: string | null) {
	if (!id || !name || !boardId) return;

	// Optimization: Don't overwrite group_id with null if it's already set
	// This prevents manual time entries (which don't have group info) from clearing sync groups
	const upsertPayload: any = {
		id,
		name,
		board_id: boardId,
		parent_item_id: parentItemId || null,
		is_active: true,
		updated_at: new Date().toISOString(),
	};

	if (groupId) {
		upsertPayload.group_id = groupId;
	}

	const { error } = await supabaseAdmin.from("monday_item").upsert(upsertPayload, { onConflict: "id" });

	if (error) {
		console.error(`[${new Date().toISOString()}] Error upserting monday_item ${id} (Board: ${boardId}):`, {
			message: error.message,
			details: error.details,
			hint: error.hint,
			code: error.code,
		});
	}
}

/**
 * Input shape for a single item in a {@link upsertMondayItemsBatch} call.
 *
 * @property id           - The monday item ID string.
 * @property name         - Display name of the item.
 * @property boardId      - The tracked (parent) board ID this item belongs to.
 * @property parentItemId - Parent item ID for subitems; omit for top-level items.
 * @property groupId      - Group ID within the board; written as-is (including `null`).
 */
interface MondayItemData {
	id: string;
	name: string;
	boardId: string;
	parentItemId?: string | null;
	groupId?: string | null;
}

/**
 * Batch upsert multiple monday items into the `monday_item` dimension table.
 *
 * Prefer this over calling {@link upsertMondayItem} in a loop during board
 * syncs. Processes items in sequential batches of 100 (Supabase's recommended
 * limit) to avoid exhausting the connection pool. Individual batch failures are
 * logged but do not abort subsequent batches.
 *
 * Unlike the single-item {@link upsertMondayItem}, this function always writes
 * `group_id` (including `null`) because it is used during full syncs where
 * group membership is known for all items.
 *
 * @param items - Array of {@link MondayItemData} objects to upsert.
 */
export async function upsertMondayItemsBatch(items: MondayItemData[]) {
	if (items.length === 0) return;

	const BATCH_SIZE = 100; // Supabase recommended batch size
	const batches: MondayItemData[][] = [];

	// Split items into batches
	for (let i = 0; i < items.length; i += BATCH_SIZE) {
		batches.push(items.slice(i, i + BATCH_SIZE));
	}

	console.log(`[upsertMondayItemsBatch] Processing ${items.length} items in ${batches.length} batches`);

	// Process batches sequentially to avoid overwhelming the connection pool
	for (let i = 0; i < batches.length; i++) {
		const batch = batches[i];
		const upsertData = batch.map((item) => ({
			id: item.id,
			name: item.name,
			board_id: item.boardId,
			parent_item_id: item.parentItemId || null,
			group_id: item.groupId || null,
			updated_at: new Date().toISOString(),
		}));

		const { error } = await supabaseAdmin.from("monday_item").upsert(upsertData, { onConflict: "id" });

		if (error) {
			console.error(`[upsertMondayItemsBatch] Error in batch ${i + 1}/${batches.length}:`, {
				message: error.message,
				details: error.details,
				hint: error.hint,
				code: error.code,
			});
			// Continue with other batches even if one fails
		}
	}

	console.log(`[upsertMondayItemsBatch] Completed ${items.length} items`);
}

/**
 * Fetch a single `time_entry` row by its UUID.
 *
 * Returns the raw DB row (not the display-ready {@link FrontendTimeEntry} shape).
 * Returns `null` (rather than throwing) when the entry is not found or on any error.
 *
 * @param id - The `time_entry.id` UUID to fetch.
 * @returns The raw `time_entry` row, or `null` if not found.
 */
export async function getTimeEntryById(id: string): Promise<TimeEntry | null> {
	const { data, error } = await supabaseAdmin.from("time_entry").select("*").eq("id", id).single();

	if (error) {
		console.error(`Error fetching time entry ${id}:`, error);
		return null;
	}

	return data;
}

/**
 * Fetch all finalized time entries for a specific monday item, across all users.
 *
 * Delegates to the `get_item_time_entries` Postgres RPC, which JOINs dimension
 * tables and returns the flattened {@link FrontendTimeEntry} shape (including
 * `user_name`, `role_name`, etc.) — not raw DB rows.
 *
 * Results are **not** cached here; the caller is responsible for caching if needed.
 *
 * @param itemId    - The monday item ID to filter by.
 * @param boardId   - The board ID the item belongs to.
 * @param startDate - Optional ISO 8601 date string for the lower bound of `start_time`.
 * @param endDate   - Optional ISO 8601 date string for the upper bound of `start_time`.
 * @returns Flattened time entries for the item, sorted by the RPC's default order.
 */
export async function getItemTimeEntries(itemId: string, boardId: string, startDate?: string, endDate?: string): Promise<FrontendTimeEntry[]> {
	const { data, error } = await supabaseAdmin.rpc("get_item_time_entries" as any, {
		p_item_id: itemId,
		p_board_id: boardId,
		p_start_date: startDate || null,
		p_end_date: endDate || null,
	});

	if (error) {
		console.error(`Error fetching time entries for item ${itemId}:`, error);
		throw error;
	}

	return data as unknown as FrontendTimeEntry[];
}

/**
 * Fetch **all** of a single user's time entries in display-ready shape, for
 * client-side search/filter/pagination (see `stores/timeEntriesStore.ts` and
 * `components/dashboard/hooks/useFilteredTimeEntries.ts`).
 *
 * Delegates to the `get_user_time_entries` Postgres RPC, which JOINs dimension
 * tables and returns the flattened {@link FrontendTimeEntry} shape (with
 * `board_name`, `item_name`, `role_name`, etc.) — not raw DB rows. The RPC caps
 * a single call at 1 000 rows (the PostgREST/RPC limit), so this function loops
 * over `p_offset` — using the `total_count` column from the first batch to know
 * when to stop — and concatenates every batch. Results are **not** cached.
 *
 * The RPC returns only `finalized` and `parked` (saved draft) entries; live
 * timers (`running`/`paused`) are excluded server-side. The entries table uses
 * `timer_state` to render draft-row styling for parked rows.
 * Each row also carries a `total_count` column (identical on every row via
 * `COUNT(*) OVER()`); it's only used internally to drive the loop and is
 * otherwise ignored by the {@link TimeEntry} type.
 *
 * @param userId - Internal `user_profiles.id` UUID; passed as `p_user_id` to the RPC.
 * @returns All of the user's entries (newest first, per the RPC's `ORDER BY start_time DESC`).
 */
export async function getAllUserTimeEntries(userId: string): Promise<{ entries: TimeEntryWithRole[] }> {
	const BATCH_SIZE = 1000; // PostgREST/RPC row cap per call
	const rows: any[] = [];
	let offset = 0;
	let total = Infinity;

	while (rows.length < total) {
		const { data, error } = await supabaseAdmin.rpc("get_user_time_entries", {
			p_user_id: userId,
			p_limit: BATCH_SIZE,
			p_offset: offset,
		} as any);

		if (error) {
			console.error("Error fetching user time entries:", error);
			throw error;
		}

		const batch = (data ?? []) as any[];
		if (batch.length === 0) break;

		rows.push(...batch);
		total = batch[0]?.total_count ?? rows.length;
		offset += batch.length;

		if (batch.length < BATCH_SIZE) break; // last batch was short — no more rows
	}

	return { entries: rows as TimeEntryWithRole[] };
}

// =====================================
// Cleanup & Hard-Delete Functions
// =====================================

/**
 * Permanently deletes a time entry row from the database. **Irreversible** — use
 * `timeEntryWrites.remove` if an undo window is required.
 *
 * Called by the cleanup cron (`/api/cron/cleanup-soft-deletes`) after the undo window
 * expires, or directly when an immediate hard delete is needed. Ownership is verified
 * against `userId` before deletion.
 *
 * @param id     - UUID of the time entry to permanently delete.
 * @param userId - Internal Supabase `user_profiles.id` — must match the entry's owner.
 * @returns The deleted {@link TimeEntry} row (fetched before deletion).
 */
export async function hardDeleteTimeEntry(id: string, userId: string): Promise<TimeEntry> {
	const entry = await getTimeEntryById(id);
	if (!entry) {
		throw new Error(`Time entry ${id} not found`);
	}

	if (entry.user_id !== userId) {
		throw new Error("Unauthorized to delete this time entry");
	}

	const { error } = await supabaseAdmin.from("time_entry").delete().eq("id", id);

	if (error) {
		throw error;
	}

	return entry;
}

/**
 * Hard-deletes time entries whose soft-delete was never restored within the undo window.
 *
 * Scans for rows where `deleted_at` is set and is older than 10 seconds — the expected
 * undo window. Each matched entry is passed to {@link hardDeleteTimeEntry} individually so
 * a single failure does not abort the rest. This function is the fallback for entries whose
 * `hard_delete:*` Redis key was lost or never written; the primary drain path is the
 * cleanup cron which reads that key queue first.
 *
 * @returns Array of {@link TimeEntry} rows that were successfully hard-deleted.
 */
export async function cleanupOrphanedSoftDeletes(): Promise<TimeEntry[]> {
	const tenSecondsAgo = new Date(Date.now() - 10000).toISOString();

	// Find orphaned soft-deleted entries
	const { data: orphanedEntries, error: fetchError } = await supabaseAdmin.from("time_entry").select("*").not("deleted_at", "is", null).lt("deleted_at", tenSecondsAgo);

	if (fetchError) {
		console.error("Error fetching orphaned soft-deletes:", fetchError);
		return [];
	}

	if (!orphanedEntries || orphanedEntries.length === 0) {
		return [];
	}

	// Hard delete them
	const deletedEntries: TimeEntry[] = [];
	for (const entry of orphanedEntries) {
		try {
			await hardDeleteTimeEntry(entry.id, entry.user_id);
			deletedEntries.push(entry);
		} catch (err) {
			console.error(`Error hard deleting orphaned entry ${entry.id}:`, err);
		}
	}

	return deletedEntries;
}

/**
 * Permanently delete monday_items trashed more than `days` ago (default 31, a 1-day
 * buffer over Monday's 30-day trash retention) along with their time entries.
 * Delegates to the purge_trashed_monday_items RPC so deletion is transactional.
 */
export async function purgeTrashedMondayItems(days = 31): Promise<{ items: number; timeEntries: number }> {
	const { data, error } = await supabaseAdmin.rpc("purge_trashed_monday_items" as any, { p_days: days });

	if (error) {
		console.error("Error purging trashed monday items:", error);
		return { items: 0, timeEntries: 0 };
	}

	const row = Array.isArray(data) ? data[0] : data;
	return {
		items: Number(row?.purged_items ?? 0),
		timeEntries: Number(row?.purged_time_entries ?? 0),
	};
}
