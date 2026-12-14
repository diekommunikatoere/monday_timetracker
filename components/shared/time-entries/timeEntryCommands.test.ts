import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api-client/client";

import { createTimeEntryCommands } from "./timeEntryCommands";

import type { TimeEntry } from "@/types/time-entry";

const entry: TimeEntry = {
	id: "entry",
	user_id: "owner",
	task_name: "Task",
	start_time: "2026-12-10T09:00:00Z",
	end_time: "2026-12-10T10:00:00Z",
	duration: 3600,
	board_id: "board",
	board_name: "Board",
	item_id: "task",
	item_name: "Task",
	role_id: "role",
	role_name: "Role",
	timer_state: "finalized",
	comment: null,
	synced_to_monday: false,
	created_at: "2026-12-10T10:00:00Z",
	updated_at: "2026-12-10T10:00:00Z",
};
const form = { date: new Date(2026, 11, 10), startTime: "09:00", endTime: "10:00", duration: "01:00", comment: "" };
const task = { boardId: "board", boardName: "Board", itemId: "task", itemName: "Task" };

function setup() {
	const post = vi.fn<(path: string, body?: unknown) => Promise<unknown>>();
	const patch = vi.fn<(path: string, body?: unknown) => Promise<unknown>>();
	const remove = vi.fn<(path: string) => Promise<unknown>>();
	const notify = vi.fn();
	const refreshLists = vi.fn();
	const commands = createTimeEntryCommands({
		api: {
			post: async <T>(path: string, body?: unknown) => (await post(path, body)) as T,
			patch: async <T>(path: string, body?: unknown) => (await patch(path, body)) as T,
			delete: async <T>(path: string) => (await remove(path)) as T,
			get: vi.fn(),
			put: vi.fn(),
			hasSession: () => true,
		},
		notify,
		refreshLists,
	});
	return { commands, post, patch, remove, notify, refreshLists };
}

describe("time-entry commands", () => {
	it("keeps a selected task when creating a manual draft without a role", async () => {
		const { commands, post } = setup();

		expect(await commands.createManual({ form, task, ownerId: "owner", asDraft: true })).toEqual({ ok: true });
		expect(post).toHaveBeenCalledWith("/api/time-entries/manual", expect.objectContaining({ ...task, taskName: "Task", asDraft: true }));
	});

	it.each([
		{ task: undefined, boardId: undefined, itemId: undefined },
		{ task: null, boardId: null, itemId: null },
		{ task: { boardId: "board", boardName: "Board" }, boardId: "board", itemId: null },
	])("distinguishes untouched, cleared, and board-only draft assignments ($boardId)", async ({ task, boardId, itemId }) => {
		const { commands, post } = setup();

		expect(await commands.saveTimer({ entryId: entry.id, form, task, asDraft: true })).toEqual({ ok: true });
		const [path, body] = post.mock.calls[0];
		expect(path).toBe("/api/timer/finalize");
		expect(body).toHaveProperty("asDraft", true);
		if (boardId === undefined) {
			expect(body).not.toHaveProperty("boardId");
			expect(body).not.toHaveProperty("itemId");
		} else {
			expect(body).toMatchObject({ boardId, itemId });
		}
	});

	it("reschedules a finalized entry with only the new interval and version", async () => {
		const { commands, patch, notify, refreshLists } = setup();

		expect(await commands.reschedule(entry, new Date("2026-12-10T14:00:00Z"), new Date("2026-12-10T14:30:00Z"))).toEqual({ ok: true });
		expect(patch).toHaveBeenCalledWith("/api/time-entries/entry", {
			start_time: "2026-12-10T14:00:00.000Z",
			end_time: "2026-12-10T14:30:00.000Z",
			duration: 1800,
			expectedUpdatedAt: entry.updated_at,
		});
		expect(notify).toHaveBeenCalledWith("Zeiteintrag aktualisiert", "positive", 2000);
		expect(refreshLists).toHaveBeenCalledOnce();
	});

	it("refreshes the calendar after a conflicting move", async () => {
		const { commands, patch, notify, refreshLists } = setup();
		patch.mockRejectedValue(new ApiError(409, "Stale", null));

		expect(await commands.reschedule(entry, new Date(entry.start_time), new Date(entry.end_time))).toEqual({
			ok: false,
			error: "Dieser Eintrag wurde von einem anderen Benutzer geändert.",
		});
		expect(notify).toHaveBeenCalledWith("Konflikt erkannt", "negative", 3000);
		expect(refreshLists).toHaveBeenCalledOnce();
	});

	it("saves a manual draft from 23:00 to 01:00 on consecutive local days", async () => {
		const { commands, post } = setup();

		expect(
			await commands.createManual({
				form: { date: new Date(2026, 11, 10), startTime: "23:00", endTime: "01:00", duration: "02:00", comment: "" },
				asDraft: true,
				ownerId: "owner",
			}),
		).toEqual({ ok: true });
		expect(post).toHaveBeenCalledWith(
			"/api/time-entries/manual",
			expect.objectContaining({
				startTime: new Date(2026, 11, 10, 23).toISOString(),
				endTime: new Date(2026, 11, 11, 1).toISOString(),
				duration: 7200,
			}),
		);
	});

	it("reports the count returned by bulk delete and refreshes before resolving", async () => {
		const { commands, post, notify, refreshLists } = setup();
		post.mockResolvedValue({ deleted: 1 });

		expect(await commands.removeMany(["a", "b"])).toEqual({ ok: true });
		expect(post).toHaveBeenCalledWith("/api/time-entries/bulk-delete", { entryIds: ["a", "b"] });
		expect(notify).toHaveBeenCalledWith("1 Einträge gelöscht", "positive", 2000);
		expect(refreshLists).toHaveBeenCalledOnce();
		expect(notify.mock.invocationCallOrder[0]).toBeLessThan(refreshLists.mock.invocationCallOrder[0]);
	});
});
