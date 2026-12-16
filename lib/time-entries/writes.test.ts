import { describe, expect, it, vi } from "vitest";

import { HttpError } from "@/lib/http-error";

import { createTimeEntryWrites } from "./writes";

import type { Actor, ColumnSyncPort, Dimensions, FinalizeTimerInput, NewTimeEntryRow, TimeEntryRepository, TimeEntryRow, TimeEntryUpdate } from "./ports";

function makeRow(overrides: Partial<TimeEntryRow> = {}): TimeEntryRow {
	return {
		id: "entry-1",
		user_id: "user-1",
		board_id: "board-1",
		item_id: "item-1",
		role_id: "role-1",
		comment: "Work",
		duration: 3600,
		start_time: "2026-06-15T09:00:00.000Z",
		end_time: "2026-06-15T10:00:00.000Z",
		timer_state: "finalized",
		synced_to_monday: false,
		created_at: "2026-06-15T10:00:00.000Z",
		updated_at: "2026-06-15T10:00:00.000Z",
		created_by: "user-1",
		updated_by: "user-1",
		deleted_at: null,
		deleted_by: null,
		...overrides,
	};
}

function makeActor(overrides: Partial<Omit<Actor, "canManageOthers">> & { canManageOthers?: boolean } = {}) {
	const canManageOthers = vi.fn(async () => overrides.canManageOthers ?? false);
	const actor: Actor = {
		id: overrides.id ?? "user-1",
		accountId: overrides.accountId ?? "acc-1",
		canManageOthers,
	};
	return { actor, canManageOthers };
}

function makeHarness(
	options: {
		rows?: TimeEntryRow[];
		profiles?: Record<string, { accountId: string; active: boolean }>;
		now?: () => number;
	} = {},
) {
	const store = new Map<string, TimeEntryRow>();
	for (const row of options.rows ?? []) {
		store.set(row.id, { ...row });
	}
	const profiles = new Map<string, { accountId: string; active: boolean }>(Object.entries(options.profiles ?? {}));
	let seq = 1;
	let currentTime = options.now ? options.now() : 1_700_000_000_000;
	const now = options.now ?? (() => currentTime);

	const lastDims: Dimensions[] = [];
	const finalizeCalls: Array<{ input: FinalizeTimerInput; actorId: string }> = [];

	const repository: TimeEntryRepository = {
		async findById(id) {
			const found = store.get(id);
			return found ? { ...found } : null;
		},
		async insert(row: NewTimeEntryRow, dims: Dimensions, actorId: string) {
			lastDims.push(dims);
			const id = row.id ?? `new-${seq++}`;
			const created = makeRow({
				...row,
				id,
				board_id: row.board_id ?? null,
				item_id: row.item_id ?? null,
				role_id: row.role_id ?? null,
				comment: row.comment ?? null,
				duration: row.duration ?? null,
				end_time: row.end_time ?? null,
				created_by: actorId,
				updated_by: actorId,
				created_at: new Date(now()).toISOString(),
				updated_at: new Date(now()).toISOString(),
			});
			store.set(id, created);
			return { ...created };
		},
		async update(id: string, fields: TimeEntryUpdate, dims: Dimensions, actorId: string) {
			lastDims.push(dims);
			const existing = store.get(id);
			if (!existing) throw new Error(`Row ${id} missing`);
			const updated: TimeEntryRow = {
				...existing,
				...fields,
				updated_by: actorId,
				updated_at: new Date(now() + 1000).toISOString(),
			};
			store.set(id, updated);
			return { ...updated };
		},
		async finalize(input: FinalizeTimerInput, actorId: string) {
			finalizeCalls.push({ input, actorId });
			const existing = store.get(input.entryId);
			if (!existing || existing.user_id !== actorId) {
				throw new Error(`Timer not found or not owned: ${input.entryId}`);
			}
			const updated: TimeEntryRow = {
				...existing,
				board_id: input.boardId ?? null,
				item_id: input.itemId ?? null,
				role_id: input.roleId ?? null,
				comment: input.comment ?? null,
				duration: input.duration ?? existing.duration,
				start_time: input.startTime ?? existing.start_time,
				end_time: input.endTime ?? existing.end_time,
				timer_state: input.asDraft ? "parked" : "finalized",
				updated_by: actorId,
				updated_at: new Date(now() + 1000).toISOString(),
			};
			store.set(input.entryId, updated);
			return { ...updated };
		},
		async softDelete(id: string, actorId: string) {
			const existing = store.get(id);
			if (!existing) throw new Error(`Row ${id} missing`);
			const deleted: TimeEntryRow = {
				...existing,
				deleted_at: new Date(now()).toISOString(),
				deleted_by: actorId,
				updated_by: actorId,
			};
			store.set(id, deleted);
			return { ...deleted };
		},
		async restore(id: string, actorId: string) {
			const existing = store.get(id);
			if (!existing) throw new Error(`Row ${id} missing`);
			const restored: TimeEntryRow = {
				...existing,
				deleted_at: null,
				deleted_by: null,
				updated_by: actorId,
			};
			store.set(id, restored);
			return { ...restored };
		},
		async targetProfile(id: string) {
			return profiles.get(id) ?? null;
		},
		async purgeDeletedBefore(cutoffIso: string) {
			let purged = 0;
			for (const [id, row] of store) {
				if (row.deleted_at !== null && row.deleted_at < cutoffIso) {
					store.delete(id);
					purged++;
				}
			}
			return purged;
		},
	};

	const syncNow = vi.fn<(entries: TimeEntryRow[], actorId: string) => void>();
	const queue = vi.fn<(entries: TimeEntryRow[], actorId: string) => void>();
	const sync: ColumnSyncPort = { syncNow, queue };

	const writes = createTimeEntryWrites({ repository, sync, now });

	return {
		writes,
		store,
		syncNow,
		queue,
		lastDims,
		finalizeCalls,
		setTime(ms: number) {
			currentTime = ms;
		},
	};
}

async function expectHttpError(promise: Promise<unknown>, statusCode: number, message?: string) {
	try {
		await promise;
		expect.unreachable(`Expected HttpError(${statusCode})`);
	} catch (err) {
		expect(err).toBeInstanceOf(HttpError);
		const httpErr = err as HttpError;
		expect(httpErr.statusCode).toBe(statusCode);
		if (message !== undefined) {
			expect(httpErr.message).toBe(message);
		}
		return httpErr;
	}
}

describe("createTimeEntryWrites", () => {
	describe("create", () => {
		it("rejects a finalized entry without board or item with 400", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor();

			await expectHttpError(
				writes.create(actor, {
					userId: "user-1",
					boardId: "board-1",
					roleId: "role-1",
					startTime: "2026-06-15T09:00:00.000Z",
					endTime: "2026-06-15T10:00:00.000Z",
				}),
				400,
				"Ungültige Aufgaben- oder Board-ID.",
			);
		});

		it("rejects a finalized entry without role with 400", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor();

			await expectHttpError(
				writes.create(actor, {
					userId: "user-1",
					boardId: "board-1",
					itemId: "item-1",
					startTime: "2026-06-15T09:00:00.000Z",
					endTime: "2026-06-15T10:00:00.000Z",
				}),
				400,
				"Ungültige Rollen-ID.",
			);
		});

		it("stores a draft without assignment and skips sync", async () => {
			const { writes, syncNow, queue } = makeHarness();
			const { actor } = makeActor();

			const created = await writes.create(actor, {
				userId: "user-1",
				asDraft: true,
				comment: "Draft note",
				startTime: "2026-06-15T09:00:00.000Z",
				endTime: "2026-06-15T10:00:00.000Z",
			});

			expect(created.timer_state).toBe("parked");
			expect(created.board_id).toBeNull();
			expect(created.item_id).toBeNull();
			expect(created.role_id).toBeNull();
			expect(syncNow).not.toHaveBeenCalled();
			expect(queue).not.toHaveBeenCalled();
		});

		it("keeps sent board, item, role, and dimensions on a manual draft without syncing", async () => {
			const { writes, syncNow, lastDims } = makeHarness();
			const { actor } = makeActor();

			const created = await writes.create(actor, {
				userId: "user-1",
				asDraft: true,
				boardId: "board-1",
				boardName: "Board One",
				itemId: "item-1",
				itemName: "Item One",
				roleId: "role-1",
				startTime: "2026-06-15T09:00:00.000Z",
				endTime: "2026-06-15T10:00:00.000Z",
			});

			expect(created.timer_state).toBe("parked");
			expect(created.board_id).toBe("board-1");
			expect(created.item_id).toBe("item-1");
			expect(created.role_id).toBe("role-1");
			expect(lastDims.at(-1)).toEqual({
				boardName: "Board One",
				itemName: "Item One",
				parentItemId: undefined,
				parentItemName: undefined,
			});
			expect(syncNow).not.toHaveBeenCalled();
		});

		it("rejects end <= start with 400", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor();

			await expectHttpError(
				writes.create(actor, {
					userId: "user-1",
					boardId: "board-1",
					itemId: "item-1",
					roleId: "role-1",
					startTime: "2026-06-15T10:00:00.000Z",
					endTime: "2026-06-15T10:00:00.000Z",
				}),
				400,
				"Die Endzeit muss nach der Startzeit liegen.",
			);
		});

		it("computes overnight duration 23:00 -> 01:00 next day as 7200s", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor();

			const created = await writes.create(actor, {
				userId: "user-1",
				boardId: "board-1",
				itemId: "item-1",
				roleId: "role-1",
				startTime: "2026-06-15T21:00:00.000Z",
				endTime: "2026-06-15T23:00:00.000Z",
			});

			expect(created.duration).toBe(7200);
		});

		it("rounds 61s duration up to 120s", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor();

			const created = await writes.create(actor, {
				userId: "user-1",
				boardId: "board-1",
				itemId: "item-1",
				roleId: "role-1",
				startTime: "2026-06-15T09:00:00.000Z",
				endTime: "2026-06-15T09:01:01.000Z",
			});

			expect(created.duration).toBe(120);
		});

		it("rejects creating for another user without permission with 403", async () => {
			const { writes } = makeHarness({
				profiles: { "user-2": { accountId: "acc-1", active: true } },
			});
			const { actor } = makeActor({ id: "user-1", canManageOthers: false });

			await expectHttpError(
				writes.create(actor, {
					userId: "user-2",
					boardId: "board-1",
					itemId: "item-1",
					roleId: "role-1",
					startTime: "2026-06-15T09:00:00.000Z",
					endTime: "2026-06-15T10:00:00.000Z",
				}),
				403,
				"Keine Berechtigung",
			);
		});

		it("rejects creating for a user in another account or an inactive user with 400", async () => {
			const { writes } = makeHarness({
				profiles: {
					"other-acc": { accountId: "acc-2", active: true },
					"inactive-user": { accountId: "acc-1", active: false },
				},
			});
			const { actor } = makeActor({ id: "user-1", accountId: "acc-1", canManageOthers: true });

			await expectHttpError(
				writes.create(actor, {
					userId: "other-acc",
					boardId: "board-1",
					itemId: "item-1",
					roleId: "role-1",
					startTime: "2026-06-15T09:00:00.000Z",
					endTime: "2026-06-15T10:00:00.000Z",
				}),
				400,
				"Ungültiger Benutzer",
			);

			await expectHttpError(
				writes.create(actor, {
					userId: "inactive-user",
					boardId: "board-1",
					itemId: "item-1",
					roleId: "role-1",
					startTime: "2026-06-15T09:00:00.000Z",
					endTime: "2026-06-15T10:00:00.000Z",
				}),
				400,
				"Inaktiver Benutzer kann nicht zugewiesen werden",
			);
		});

		it("stamps created_by and updated_by with actor and triggers syncNow for finalized entries", async () => {
			const { writes, syncNow } = makeHarness({
				profiles: { "user-2": { accountId: "acc-1", active: true } },
			});
			const { actor } = makeActor({ id: "admin-1", accountId: "acc-1", canManageOthers: true });

			const created = await writes.create(actor, {
				userId: "user-2",
				boardId: "board-1",
				itemId: "item-1",
				roleId: "role-1",
				startTime: "2026-06-15T09:00:00.000Z",
				endTime: "2026-06-15T10:00:00.000Z",
			});

			expect(created.user_id).toBe("user-2");
			expect(created.created_by).toBe("admin-1");
			expect(created.updated_by).toBe("admin-1");
			expect(syncNow).toHaveBeenCalledTimes(1);
			expect(syncNow).toHaveBeenCalledWith([created], "admin-1");
		});
	});

	describe("update", () => {
		it("rejects an end-only edit that inverts the stored interval", async () => {
			const row = makeRow();
			const { writes, queue } = makeHarness({ rows: [row] });
			const { actor } = makeActor();

			await expectHttpError(writes.update(actor, row.id, { end_time: "2026-06-15T08:59:00Z" }), 400, "Die Endzeit muss nach der Startzeit liegen.");
			expect(queue).not.toHaveBeenCalled();
		});

		it("returns 404 for unknown id", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor();

			await expectHttpError(writes.update(actor, "missing", { comment: "hi" }), 404, "Zeiteintrag nicht gefunden");
		});

		it("returns 403 when non-owner lacks permission", async () => {
			const { writes } = makeHarness({ rows: [makeRow({ id: "e1", user_id: "owner-1" })] });
			const { actor } = makeActor({ id: "other-1", canManageOthers: false });

			await expectHttpError(writes.update(actor, "e1", { board_id: "board-1", item_id: "item-1", role_id: "role-1" }), 403, "Keine Berechtigung");
		});

		it("does not ask canManageOthers for an owner plain edit", async () => {
			const { writes } = makeHarness({ rows: [makeRow({ id: "e1", user_id: "user-1" })] });
			const { actor, canManageOthers } = makeActor({ id: "user-1", canManageOthers: false });

			await writes.update(actor, "e1", { board_id: "board-1", item_id: "item-1", role_id: "role-1", comment: "Updated" });

			expect(canManageOthers).not.toHaveBeenCalled();
		});

		it("stores user_id change for a privileged owner and silently drops it for a non-privileged owner", async () => {
			const { writes: w1 } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1" })],
				profiles: { "user-2": { accountId: "acc-1", active: true } },
			});
			const { actor: privileged } = makeActor({ id: "user-1", canManageOthers: true });

			const reassigned = await w1.update(privileged, "e1", {
				board_id: "board-1",
				item_id: "item-1",
				role_id: "role-1",
				user_id: "user-2",
			});
			expect(reassigned.user_id).toBe("user-2");

			const { writes: w2 } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1" })],
				profiles: { "user-2": { accountId: "acc-1", active: true } },
			});
			const { actor: unprivileged } = makeActor({ id: "user-1", canManageOthers: false });

			const unchanged = await w2.update(unprivileged, "e1", {
				board_id: "board-1",
				item_id: "item-1",
				role_id: "role-1",
				user_id: "user-2",
			});
			expect(unchanged.user_id).toBe("user-1");
		});

		it("returns 409 with message on stale expectedUpdatedAt", async () => {
			const { writes } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1", updated_at: "2026-06-15T10:00:00.000Z" })],
			});
			const { actor } = makeActor({ id: "user-1" });

			const err = await expectHttpError(writes.update(actor, "e1", { board_id: "board-1", item_id: "item-1", role_id: "role-1" }, "2026-06-15T09:59:00.000Z"), 409, "Konkurrenzänderung erkannt");
			expect(err.extra).toEqual({
				message: "Dieser Eintrag wurde von einem anderen Benutzer geändert. Bitte aktualisieren Sie die Seite und versuchen Sie es erneut.",
			});
		});

		it("drops timer_state from patch", async () => {
			const { writes } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1", timer_state: "parked", board_id: null, item_id: null, role_id: null })],
			});
			const { actor } = makeActor({ id: "user-1" });

			const updated = await writes.update(actor, "e1", { timer_state: "finalized", comment: "still parked" });

			expect(updated.timer_state).toBe("parked");
			expect(updated.comment).toBe("still parked");
		});

		it("queues [old, new] for finalized entries and queues nothing for parked -> parked", async () => {
			const finalizedRow = makeRow({ id: "e1", user_id: "user-1", timer_state: "finalized" });
			const { writes: w1, queue: q1 } = makeHarness({ rows: [finalizedRow] });
			const { actor } = makeActor({ id: "user-1" });

			const updated = await w1.update(actor, "e1", { board_id: "board-1", item_id: "item-2", role_id: "role-1" });
			expect(q1).toHaveBeenCalledTimes(1);
			expect(q1).toHaveBeenCalledWith([finalizedRow, updated], "user-1");

			const parkedRow = makeRow({ id: "e2", user_id: "user-1", timer_state: "parked", board_id: null, item_id: null, role_id: null });
			const { writes: w2, queue: q2 } = makeHarness({ rows: [parkedRow] });
			await w2.update(actor, "e2", { comment: "draft edit" });
			expect(q2).not.toHaveBeenCalled();
		});

		it("allows patching a finalized entry with times only without resending board/item/role", async () => {
			const { writes } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1", timer_state: "finalized", board_id: "board-1", item_id: "item-1", role_id: "role-1" })],
			});
			const { actor } = makeActor({ id: "user-1" });

			const updated = await writes.update(actor, "e1", {
				start_time: "2026-06-15T11:00:00.000Z",
				end_time: "2026-06-15T12:00:00.000Z",
				duration: 3600,
			});

			expect(updated.board_id).toBe("board-1");
			expect(updated.item_id).toBe("item-1");
			expect(updated.role_id).toBe("role-1");
			expect(updated.start_time).toBe("2026-06-15T11:00:00.000Z");
		});

		it("rejects clearing role_id or item_id on a finalized entry with 400", async () => {
			const { writes } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1", timer_state: "finalized", board_id: "board-1", item_id: "item-1", role_id: "role-1" })],
			});
			const { actor } = makeActor({ id: "user-1" });

			await expectHttpError(writes.update(actor, "e1", { role_id: null }), 400, "Ungültige Rollen-ID.");
			await expectHttpError(writes.update(actor, "e1", { item_id: null }), 400, "Ungültige Aufgaben- oder Board-ID.");
		});
	});

	describe("finalize", () => {
		it("rejects non-draft finalize without item or role with 400", async () => {
			const { writes } = makeHarness({
				rows: [makeRow({ id: "t1", user_id: "user-1", timer_state: "running", board_id: null, item_id: null, role_id: null })],
			});
			const { actor } = makeActor({ id: "user-1" });

			await expectHttpError(writes.finalize(actor, { entryId: "t1", boardId: "board-1", roleId: "role-1" }), 400, "Ungültige Aufgaben- oder Board-ID.");
			await expectHttpError(writes.finalize(actor, { entryId: "t1", boardId: "board-1", itemId: "item-1" }), 400, "Ungültige Rollen-ID.");
		});

		it("triggers syncNow only when not a draft", async () => {
			const { writes, syncNow } = makeHarness({
				rows: [makeRow({ id: "t1", user_id: "user-1", timer_state: "running", board_id: null, item_id: null, role_id: null }), makeRow({ id: "t2", user_id: "user-1", timer_state: "running", board_id: null, item_id: null, role_id: null })],
			});
			const { actor } = makeActor({ id: "user-1" });

			await writes.finalize(actor, { entryId: "t1", asDraft: true, comment: "parked" });
			expect(syncNow).not.toHaveBeenCalled();

			const finalized = await writes.finalize(actor, {
				entryId: "t2",
				boardId: "board-1",
				itemId: "item-1",
				roleId: "role-1",
			});
			expect(syncNow).toHaveBeenCalledTimes(1);
			expect(syncNow).toHaveBeenCalledWith([finalized], "user-1");
		});

		it("keeps stored assignment and comment when fields are undefined and clears them when null", async () => {
			const { writes } = makeHarness({
				rows: [
					makeRow({
						id: "t1",
						user_id: "user-1",
						timer_state: "running",
						board_id: "board-1",
						item_id: "item-1",
						role_id: "role-1",
						comment: "existing note",
					}),
				],
			});
			const { actor } = makeActor({ id: "user-1" });

			const kept = await writes.finalize(actor, { entryId: "t1", asDraft: true });
			expect(kept.board_id).toBe("board-1");
			expect(kept.item_id).toBe("item-1");
			expect(kept.role_id).toBe("role-1");
			expect(kept.comment).toBe("existing note");

			const cleared = await writes.finalize(actor, {
				entryId: "t1",
				asDraft: true,
				boardId: null,
				itemId: null,
				roleId: null,
				comment: null,
			});
			expect(cleared.board_id).toBeNull();
			expect(cleared.item_id).toBeNull();
			expect(cleared.role_id).toBeNull();
			expect(cleared.comment).toBeNull();
		});

		it("allows finalizing a pre-assigned timer when assignment fields are omitted", async () => {
			const { writes, syncNow } = makeHarness({
				rows: [
					makeRow({
						id: "t1",
						user_id: "user-1",
						timer_state: "running",
						board_id: "board-1",
						item_id: "item-1",
						role_id: "role-1",
						comment: "pre-assigned",
					}),
				],
			});
			const { actor } = makeActor({ id: "user-1" });

			const finalized = await writes.finalize(actor, { entryId: "t1" });
			expect(finalized.timer_state).toBe("finalized");
			expect(finalized.board_id).toBe("board-1");
			expect(finalized.item_id).toBe("item-1");
			expect(finalized.role_id).toBe("role-1");
			expect(finalized.comment).toBe("pre-assigned");
			expect(syncNow).toHaveBeenCalledTimes(1);
		});

		it("rejects an explicit window whose end is not after its start with 400", async () => {
			const { writes, finalizeCalls } = makeHarness({
				rows: [makeRow({ id: "t1", user_id: "user-1", timer_state: "running" })],
			});
			const { actor } = makeActor({ id: "user-1" });

			await expectHttpError(writes.finalize(actor, { entryId: "t1", startTime: "2026-06-15T14:00:00.000Z", endTime: "2026-06-15T13:00:00.000Z" }), 400, "Die Endzeit muss nach der Startzeit liegen.");
			expect(finalizeCalls).toHaveLength(0);
		});

		it("returns 404 for an unknown entry and 403 for another user's entry", async () => {
			const { writes } = makeHarness({
				rows: [makeRow({ id: "foreign-1", user_id: "owner-1", timer_state: "running" })],
			});
			const { actor } = makeActor({ id: "other-1", canManageOthers: true });

			await expectHttpError(writes.finalize(actor, { entryId: "missing", asDraft: true }), 404, "Zeiteintrag nicht gefunden");
			await expectHttpError(writes.finalize(actor, { entryId: "foreign-1", asDraft: true }), 403, "Keine Berechtigung");
		});
	});

	describe("remove and restore", () => {
		it("enforces 403 on remove and restore for non-owner without permission", async () => {
			const { writes } = makeHarness({ rows: [makeRow({ id: "e1", user_id: "owner-1" })] });
			const { actor: owner } = makeActor({ id: "owner-1" });
			const { actor: other } = makeActor({ id: "other-1", canManageOthers: false });

			await expectHttpError(writes.remove(other, "e1"), 403, "Keine Berechtigung");

			const { undoToken } = await writes.remove(owner, "e1");
			// Forged token with other's userId still hits 403 on ownership check
			const forged = Buffer.from(JSON.stringify({ entryId: "e1", userId: "other-1", exp: 1_700_000_005_000 })).toString("base64");
			await expectHttpError(writes.restore(other, "e1", forged), 403, "Keine Berechtigung");
			// Original token belongs to owner-1 so other gets 400 token mismatch
			await expectHttpError(writes.restore(other, "e1", undoToken), 400);
		});

		it("round-trips undo token and queues finalized entries on remove and restore", async () => {
			const { writes, queue } = makeHarness({ rows: [makeRow({ id: "e1", user_id: "user-1", timer_state: "finalized" })] });
			const { actor } = makeActor({ id: "user-1" });

			const { entry: deleted, undoToken } = await writes.remove(actor, "e1");
			expect(deleted.deleted_at).not.toBeNull();
			expect(queue).toHaveBeenCalledWith([deleted], "user-1");

			const restored = await writes.restore(actor, "e1", undoToken);
			expect(restored.deleted_at).toBeNull();
			expect(queue).toHaveBeenCalledWith([restored], "user-1");
			expect(queue).toHaveBeenCalledTimes(2);
		});

		it("does not queue sync for parked entries on remove or restore", async () => {
			const { writes, queue } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1", timer_state: "parked", board_id: null, item_id: null, role_id: null })],
			});
			const { actor } = makeActor({ id: "user-1" });

			const { undoToken } = await writes.remove(actor, "e1");
			await writes.restore(actor, "e1", undoToken);
			expect(queue).not.toHaveBeenCalled();
		});

		it("restores 9 minutes after delete and rejects the token after 11 minutes with 400", async () => {
			const harness = makeHarness({ rows: [makeRow({ id: "e1", user_id: "user-1" }), makeRow({ id: "e2", user_id: "user-1" })] });
			const { actor } = makeActor({ id: "user-1" });

			const { undoToken: firstToken } = await harness.writes.remove(actor, "e1");
			const { undoToken: secondToken } = await harness.writes.remove(actor, "e2");

			harness.setTime(1_700_000_540_000);
			const restored = await harness.writes.restore(actor, "e1", firstToken);
			expect(restored.deleted_at).toBeNull();

			harness.setTime(1_700_000_660_000);
			await expectHttpError(harness.writes.restore(actor, "e2", secondToken), 400, "Ungültiges oder abgelaufenes Rückgängig-Token");
		});

		it("rejects removing a running or paused timer with 409 and leaves the row untouched", async () => {
			const running = makeRow({ id: "run-1", user_id: "user-1", timer_state: "running" });
			const paused = makeRow({ id: "pause-1", user_id: "user-1", timer_state: "paused" });
			const { writes, store, queue } = makeHarness({ rows: [running, paused] });
			const { actor } = makeActor({ id: "user-1" });

			await expectHttpError(writes.remove(actor, "run-1"), 409, "Laufende oder pausierte Timer können nicht gelöscht werden.");
			await expectHttpError(writes.remove(actor, "pause-1"), 409, "Laufende oder pausierte Timer können nicht gelöscht werden.");
			expect(store.get("run-1")).toEqual(running);
			expect(store.get("pause-1")).toEqual(paused);
			expect(queue).not.toHaveBeenCalled();
		});

		it("returns 404 when updating, finalizing or removing a soft-deleted entry", async () => {
			const { writes, store } = makeHarness({
				rows: [makeRow({ id: "e1", user_id: "user-1", timer_state: "finalized", deleted_at: "2026-06-15T11:00:00.000Z", deleted_by: "user-1" }), makeRow({ id: "t1", user_id: "user-1", timer_state: "parked", deleted_at: "2026-06-15T11:00:00.000Z", deleted_by: "user-1" })],
			});
			const { actor } = makeActor({ id: "user-1" });

			await expectHttpError(writes.update(actor, "e1", { comment: "stale tab" }), 404, "Zeiteintrag nicht gefunden");
			await expectHttpError(writes.finalize(actor, { entryId: "t1" }), 404, "Zeiteintrag nicht gefunden");
			await expectHttpError(writes.remove(actor, "e1"), 404, "Zeiteintrag nicht gefunden");
			expect(store.get("e1")?.deleted_at).toBe("2026-06-15T11:00:00.000Z");
			expect(store.get("e1")?.comment).toBe("Work");
		});

		it("rejects another actor's undo token with 400", async () => {
			const { writes } = makeHarness({ rows: [makeRow({ id: "e1", user_id: "user-1" })] });
			const { actor: owner } = makeActor({ id: "user-1" });
			const { actor: admin } = makeActor({ id: "admin-1", canManageOthers: true });

			const { undoToken } = await writes.remove(owner, "e1");
			await expectHttpError(writes.restore(admin, "e1", undoToken), 400, "Ungültiges oder abgelaufenes Rückgängig-Token");
		});

		it("returns 404 when removing or restoring an unknown entry", async () => {
			const { writes } = makeHarness();
			const { actor } = makeActor({ id: "user-1" });

			await expectHttpError(writes.remove(actor, "missing"), 404, "Zeiteintrag nicht gefunden");

			const token = Buffer.from(JSON.stringify({ entryId: "missing", userId: "user-1", exp: 1_700_000_005_000 })).toString("base64");
			await expectHttpError(writes.restore(actor, "missing", token), 404, "Zeiteintrag nicht gefunden");
		});
	});

	describe("purgeExpired", () => {
		it("hard-deletes entries soft-deleted more than 7 days ago and keeps younger and live rows", async () => {
			const { writes, store } = makeHarness({
				now: () => Date.parse("2026-06-15T12:00:00.000Z"),
				rows: [makeRow({ id: "old", deleted_at: "2026-06-08T11:59:59.000Z", deleted_by: "user-1" }), makeRow({ id: "young", deleted_at: "2026-06-08T12:00:01.000Z", deleted_by: "user-1" }), makeRow({ id: "live" })],
			});

			expect(await writes.purgeExpired()).toBe(1);
			expect([...store.keys()]).toEqual(["young", "live"]);
		});
	});

	describe("removeMany", () => {
		it("stays owner-only even with permission and counts failures without aborting", async () => {
			const { writes, queue } = makeHarness({
				rows: [makeRow({ id: "own-1", user_id: "user-1", timer_state: "finalized" }), makeRow({ id: "foreign-1", user_id: "user-2", timer_state: "finalized" }), makeRow({ id: "own-2", user_id: "user-1", timer_state: "finalized" })],
			});
			const { actor, canManageOthers } = makeActor({ id: "user-1", canManageOthers: true });

			const result = await writes.removeMany(actor, ["own-1", "foreign-1", "own-2"]);

			expect(result.deleted).toBe(2);
			expect(result.failed).toBe(1);
			expect(result.errors).toHaveLength(1);
			expect(canManageOthers).not.toHaveBeenCalled();
			expect(queue).toHaveBeenCalledTimes(2);
		});
	});
});
