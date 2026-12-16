import { HttpError } from "@/lib/http-error";
import { PRIVILEGED_EDITABLE_TIME_ENTRY_FIELDS, SELF_EDITABLE_TIME_ENTRY_FIELDS } from "@/lib/permissions/timeEntry";
import { roundDuration } from "@/lib/time/formatting";

import type { Actor, ColumnSyncPort, CreateTimeEntryInput, Dimensions, FinalizeTimerInput, TimeEntryPatch, TimeEntryRepository, TimeEntryRow, TimeEntryUpdate, TimeEntryWrites } from "./ports";

/** How long the server accepts an undo token after a delete. Outlives the 10 s client notification. */
const UNDO_WINDOW_MS = 10 * 60_000;
/** How long a soft-deleted entry is kept before {@link TimeEntryWrites.purgeExpired} hard-deletes it. */
const SOFT_DELETE_RETENTION_MS = 7 * 24 * 60 * 60_000;
const BULK_DELETE_BATCH_SIZE = 20;

export function createTimeEntryWrites(deps: { repository: TimeEntryRepository; sync: ColumnSyncPort; now?: () => number }): TimeEntryWrites {
	const { repository, sync } = deps;
	const now = deps.now ?? (() => Date.now());

	async function assertAssignableUser(actor: Actor, targetUserId: string): Promise<void> {
		const target = await repository.targetProfile(targetUserId);
		if (!target || target.accountId !== actor.accountId) {
			throw new HttpError(400, "Ungültiger Benutzer");
		}
		if (!target.active) {
			throw new HttpError(400, "Inaktiver Benutzer kann nicht zugewiesen werden");
		}
	}

	/** Loads an entry that is not soft-deleted; a deleted one is 404 so a stale tab cannot edit it or restart its retention clock. */
	async function findLive(id: string): Promise<TimeEntryRow> {
		const entry = await repository.findById(id);
		if (!entry || entry.deleted_at !== null) {
			throw new HttpError(404, "Zeiteintrag nicht gefunden");
		}
		return entry;
	}

	/** Rejects an unparseable window or one whose end is not after its start (400). A `null` end (live timer) is not checked. */
	function assertTimeWindow(startTime: string, endTime: string | null): void {
		const start = Date.parse(startTime);
		const end = endTime === null ? null : Date.parse(endTime);
		if (!Number.isFinite(start) || (end !== null && !Number.isFinite(end))) {
			throw new HttpError(400, "Ungültiges Start- oder Endzeitformat.");
		}
		if (end !== null && end <= start) {
			throw new HttpError(400, "Die Endzeit muss nach der Startzeit liegen.");
		}
	}

	async function create(actor: Actor, input: CreateTimeEntryInput): Promise<TimeEntryRow> {
		if (!input.userId) {
			throw new HttpError(400, "Ungültige Benutzer-ID.");
		}

		if (input.userId !== actor.id) {
			if (!(await actor.canManageOthers())) {
				throw new HttpError(403, "Keine Berechtigung");
			}
			await assertAssignableUser(actor, input.userId);
		}

		if (!input.asDraft) {
			if (!input.boardId || !input.itemId) {
				throw new HttpError(400, "Ungültige Aufgaben- oder Board-ID.");
			}
			if (!input.roleId) {
				throw new HttpError(400, "Ungültige Rollen-ID.");
			}
		}

		let finalStartTime: string;
		let finalEndTime: string;
		let finalDuration: number;

		if (input.startTime && input.endTime) {
			assertTimeWindow(input.startTime, input.endTime);
			const startDate = new Date(input.startTime);
			const endDate = new Date(input.endTime);
			const rawDuration = Math.floor((endDate.getTime() - startDate.getTime()) / 1000);

			finalStartTime = startDate.toISOString();
			finalEndTime = endDate.toISOString();
			finalDuration = roundDuration(rawDuration);
		} else {
			if (!input.duration || input.duration <= 0) {
				throw new HttpError(400, "Ungültige Dauer.");
			}
			if (!input.date) {
				throw new HttpError(400, "Ungültiges Datum.");
			}

			const startDate = new Date(input.date);
			if (isNaN(startDate.getTime())) {
				throw new HttpError(400, "Ungültiges Datum.");
			}

			finalStartTime = startDate.toISOString();
			finalDuration = roundDuration(input.duration);
			finalEndTime = new Date(startDate.getTime() + finalDuration * 1000).toISOString();
		}

		const dims: Dimensions = {
			boardName: input.boardName,
			itemName: input.itemName,
			parentItemId: input.parentItemId,
			parentItemName: input.parentItemName,
		};

		const created = await repository.insert(
			{
				user_id: input.userId,
				comment: input.comment || null,
				board_id: input.boardId || null,
				item_id: input.itemId || null,
				role_id: input.roleId || null,
				duration: finalDuration,
				start_time: finalStartTime,
				end_time: finalEndTime,
				timer_state: input.asDraft ? "parked" : "finalized",
			},
			dims,
			actor.id,
		);

		if (created.timer_state === "finalized") {
			sync.syncNow([created], actor.id);
		}

		return created;
	}

	async function update(actor: Actor, id: string, patch: TimeEntryPatch, expectedUpdatedAt?: string): Promise<TimeEntryRow> {
		const oldEntry = await findLive(id);

		const isOwner = oldEntry.user_id === actor.id;
		const wantsReassign = patch.user_id !== undefined && patch.user_id !== oldEntry.user_id;
		let canManageOthers = false;

		if (!isOwner || wantsReassign) {
			canManageOthers = await actor.canManageOthers();
		}

		if (!isOwner && !canManageOthers) {
			throw new HttpError(403, "Keine Berechtigung");
		}

		if (expectedUpdatedAt && oldEntry.updated_at !== expectedUpdatedAt) {
			throw new HttpError(409, "Konkurrenzänderung erkannt", {
				message: "Dieser Eintrag wurde von einem anderen Benutzer geändert. Bitte aktualisieren Sie die Seite und versuchen Sie es erneut.",
			});
		}

		const dims: Dimensions = {
			boardName: patch.board_name,
			itemName: patch.item_name,
			parentItemId: patch.parent_item_id,
			parentItemName: patch.parent_item_name,
		};

		const editableFields: readonly string[] = canManageOthers ? PRIVILEGED_EDITABLE_TIME_ENTRY_FIELDS : SELF_EDITABLE_TIME_ENTRY_FIELDS;
		const fields: TimeEntryUpdate = {};
		for (const field of editableFields) {
			const value = (patch as Record<string, unknown>)[field];
			if (value !== undefined) {
				(fields as Record<string, unknown>)[field] = value;
			}
		}

		if (fields.user_id && fields.user_id !== oldEntry.user_id) {
			await assertAssignableUser(actor, fields.user_id);
		} else {
			delete fields.user_id;
		}

		if (oldEntry.timer_state === "finalized") {
			const mergedBoardId = "board_id" in fields ? fields.board_id : oldEntry.board_id;
			const mergedItemId = "item_id" in fields ? fields.item_id : oldEntry.item_id;
			const mergedRoleId = "role_id" in fields ? fields.role_id : oldEntry.role_id;

			if (!mergedBoardId || !mergedItemId) {
				throw new HttpError(400, "Ungültige Aufgaben- oder Board-ID.");
			}
			if (!mergedRoleId) {
				throw new HttpError(400, "Ungültige Rollen-ID.");
			}
		}

		if (fields.start_time !== undefined || fields.end_time !== undefined) {
			assertTimeWindow(fields.start_time ?? oldEntry.start_time, fields.end_time === undefined ? oldEntry.end_time : fields.end_time);
		}

		if (fields.duration !== undefined && fields.duration !== null) {
			fields.duration = roundDuration(fields.duration);
		}

		const newEntry = await repository.update(id, fields, dims, actor.id);

		if (oldEntry.timer_state === "finalized" || newEntry.timer_state === "finalized") {
			sync.queue([oldEntry, newEntry], actor.id);
		}

		return newEntry;
	}

	async function finalize(actor: Actor, input: FinalizeTimerInput): Promise<TimeEntryRow> {
		if (!input.entryId) {
			throw new HttpError(400, "Ungültige Eintrags-ID.");
		}

		const existing = await findLive(input.entryId);
		if (existing.user_id !== actor.id) {
			throw new HttpError(403, "Keine Berechtigung");
		}

		if (input.startTime !== undefined || input.endTime !== undefined) {
			assertTimeWindow(input.startTime ?? existing.start_time, input.endTime ?? existing.end_time);
		}

		const merged: FinalizeTimerInput = {
			...input,
			boardId: input.boardId !== undefined ? input.boardId : existing.board_id,
			itemId: input.itemId !== undefined ? input.itemId : existing.item_id,
			roleId: input.roleId !== undefined ? input.roleId : existing.role_id,
			comment: input.comment !== undefined ? input.comment : existing.comment,
		};

		if (!merged.asDraft) {
			if (!merged.boardId || !merged.itemId) {
				throw new HttpError(400, "Ungültige Aufgaben- oder Board-ID.");
			}
			if (!merged.roleId) {
				throw new HttpError(400, "Ungültige Rollen-ID.");
			}
		}

		const entry = await repository.finalize(merged, actor.id);

		if (!merged.asDraft && entry.timer_state === "finalized") {
			sync.syncNow([entry], actor.id);
		}

		return entry;
	}

	async function remove(actor: Actor, id: string): Promise<{ entry: TimeEntryRow; undoToken: string }> {
		const entry = await findLive(id);

		if (entry.user_id !== actor.id && !(await actor.canManageOthers())) {
			throw new HttpError(403, "Keine Berechtigung");
		}

		// timer_start's single-active-timer guard ignores deleted_at, so a soft-deleted
		// running/paused entry would block the user from starting a timer for a week.
		if (entry.timer_state === "running" || entry.timer_state === "paused") {
			throw new HttpError(409, "Laufende oder pausierte Timer können nicht gelöscht werden.");
		}

		const deleted = await repository.softDelete(id, actor.id);

		const undoToken = Buffer.from(
			JSON.stringify({
				entryId: id,
				userId: actor.id,
				exp: now() + UNDO_WINDOW_MS,
			}),
		).toString("base64");

		if (deleted.timer_state === "finalized") {
			sync.queue([deleted], actor.id);
		}

		return { entry: deleted, undoToken };
	}

	async function restore(actor: Actor, id: string, undoToken: string): Promise<TimeEntryRow> {
		if (!undoToken) {
			throw new HttpError(400, "Ungültiges oder abgelaufenes Rückgängig-Token");
		}

		try {
			const decoded = JSON.parse(Buffer.from(undoToken, "base64").toString());
			if (decoded.entryId !== id || decoded.userId !== actor.id || decoded.exp < now()) {
				throw new Error("Invalid or expired undo token");
			}
		} catch {
			throw new HttpError(400, "Ungültiges oder abgelaufenes Rückgängig-Token");
		}

		const existing = await repository.findById(id);
		if (!existing) {
			throw new HttpError(404, "Zeiteintrag nicht gefunden");
		}

		if (existing.user_id !== actor.id && !(await actor.canManageOthers())) {
			throw new HttpError(403, "Keine Berechtigung");
		}

		const restored = await repository.restore(id, actor.id);

		if (restored.timer_state === "finalized") {
			sync.queue([restored], actor.id);
		}

		return restored;
	}

	async function removeMany(actor: Actor, ids: string[]): Promise<{ deleted: number; failed: number; errors: string[] }> {
		const ownerOnlyActor: Actor = {
			id: actor.id,
			accountId: actor.accountId,
			canManageOthers: async () => false,
		};

		const results = {
			deleted: 0,
			failed: 0,
			errors: [] as string[],
		};

		for (let i = 0; i < ids.length; i += BULK_DELETE_BATCH_SIZE) {
			const batch = ids.slice(i, i + BULK_DELETE_BATCH_SIZE);
			const settled = await Promise.allSettled(batch.map((id) => remove(ownerOnlyActor, id)));

			settled.forEach((result, index) => {
				if (result.status === "fulfilled") {
					results.deleted++;
				} else {
					results.failed++;
					const reason = result.reason as { message?: string } | undefined;
					results.errors.push(`Entry ${batch[index]}: ${reason?.message || "Unknown error"}`);
				}
			});
		}

		return results;
	}

	async function purgeExpired(): Promise<number> {
		return repository.purgeDeletedBefore(new Date(now() - SOFT_DELETE_RETENTION_MS).toISOString());
	}

	return {
		create,
		update,
		finalize,
		remove,
		restore,
		removeMany,
		purgeExpired,
	};
}
