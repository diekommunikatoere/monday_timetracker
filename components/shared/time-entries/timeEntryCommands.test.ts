import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api-client/client";

import { createTimeEntryCommands, entryFormValues } from "./timeEntryCommands";

import type { ToastAction } from "@/components/providers/ToastProvider";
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

function setup(hasSession = true) {
	const post = vi.fn<(path: string, body?: unknown) => Promise<unknown>>();
	const patch = vi.fn<(path: string, body?: unknown) => Promise<unknown>>();
	const remove = vi.fn<(path: string) => Promise<unknown>>();
	const notify = vi.fn<(message: string, type: string, duration: number, action?: ToastAction) => void>();
	const refreshLists = vi.fn();
	const commands = createTimeEntryCommands({
		api: {
			post: async <T>(path: string, body?: unknown) => (await post(path, body)) as T,
			patch: async <T>(path: string, body?: unknown) => (await patch(path, body)) as T,
			delete: async <T>(path: string) => (await remove(path)) as T,
			get: vi.fn(),
			put: vi.fn(),
			hasSession: () => hasSession,
		},
		notify,
		refreshLists,
	});
	return { commands, post, patch, remove, notify, refreshLists };
}

function requests({ commands, post, patch, remove }: ReturnType<typeof setup>) {
	const draft = { ...entry, timer_state: "parked" } as const;
	const assignment = { form, task, roleId: "role" };
	return {
		createManual: { run: () => commands.createManual({ ...assignment, ownerId: "owner", asDraft: false }), transport: post },
		saveTimer: { run: () => commands.saveTimer({ ...assignment, entryId: entry.id, asDraft: false }), transport: post },
		update: { run: () => commands.update(entry, assignment), transport: patch },
		updateDraft: { run: () => commands.update(draft, { form, roleId: null }), transport: patch },
		reschedule: { run: () => commands.reschedule(entry, new Date(entry.start_time), new Date(entry.end_time)), transport: patch },
		remove: { run: () => commands.remove(entry), transport: remove },
		removeMany: { run: () => commands.removeMany([entry.id]), transport: post },
	};
}

describe("time-entry commands", () => {
	it.each(["createManual", "saveTimer", "update", "updateDraft", "reschedule", "remove", "removeMany"] as const)("%s does not send requests without a session", async (operation) => {
		const harness = setup(false);
		const { run, transport } = requests(harness)[operation];
		expect(await run()).toEqual({ ok: false, error: "Keine Sitzung" });
		expect(transport).not.toHaveBeenCalled();
		expect(harness.notify).not.toHaveBeenCalled();
	});

	it("validates duration before assignment without sending a request", async () => {
		const { commands, post } = setup();
		const input = { form, ownerId: "owner", asDraft: false };
		expect(await commands.createManual({ ...input, form: { ...form, duration: "00:00" } })).toEqual({ ok: false, error: "Bitte gib eine Dauer an" });
		expect(await commands.createManual(input)).toEqual({ ok: false, error: "Bitte wähle eine Aufgabe und Rolle aus" });
		expect(post).not.toHaveBeenCalled();
	});

	it.each(["createManual", "saveTimer"] as const)("%s confirms a finalized save and starts the refresh before resolving", async (operation) => {
		const harness = setup();
		const order: string[] = [];
		harness.refreshLists.mockImplementation(() => order.push("refresh"));
		const result = await requests(harness)
			[operation].run()
			.then((outcome) => {
				order.push("resolve");
				return outcome;
			});
		expect(result).toEqual({ ok: true });
		expect(harness.notify).toHaveBeenCalledWith("Zeiteintrag gespeichert.", "positive", 2000);
		expect(order).toEqual(["refresh", "resolve"]);
	});

	it.each(["createManual", "saveTimer", "update", "updateDraft", "reschedule", "remove"] as const)("%s reports permission denial", async (operation) => {
		const harness = setup();
		const { run, transport } = requests(harness)[operation];
		transport.mockRejectedValue(new ApiError(403, "Forbidden", null));
		expect(await run()).toEqual({ ok: false, error: "Keine Berechtigung" });
		expect(harness.notify).toHaveBeenCalledWith("Keine Berechtigung", "negative", 3000);
		expect(harness.refreshLists).toHaveBeenCalledTimes(operation === "reschedule" ? 1 : 0);
	});

	it.each([
		["createManual", "Fehler beim Speichern", "Fehler beim Speichern"],
		["saveTimer", "Fehler beim Speichern", "Fehler beim Speichern des Zeiteintrags"],
		["update", "Fehler beim Aktualisieren", "Fehler beim Aktualisieren"],
		["reschedule", "Fehler beim Aktualisieren", "Fehler beim Aktualisieren"],
		["remove", "Fehler beim Löschen", "Fehler beim Löschen"],
		["removeMany", "Fehler beim Löschen", "Fehler beim Löschen"],
	] as const)("%s uses the operation-specific fallback on failure", async (operation, toast, error) => {
		const harness = setup();
		const { run, transport } = requests(harness)[operation];
		transport.mockRejectedValue(new Error("offline"));
		expect(await run()).toEqual({ ok: false, error });
		expect(harness.notify).toHaveBeenCalledWith(toast, "negative", 2000);
		expect(harness.refreshLists).toHaveBeenCalledTimes(operation === "reschedule" ? 1 : 0);
	});

	it("updates a finalized assignment, sending the owner only on reassignment", async () => {
		const { commands, patch, notify } = setup();
		const input = { form, task, roleId: "role" };

		await commands.update(entry, { ...input, ownerId: entry.user_id });
		await commands.update(entry, { ...input, ownerId: "new-owner" });

		const body = { board_id: "board", item_id: "task", role_id: "role", expectedUpdatedAt: entry.updated_at };
		expect(patch).toHaveBeenNthCalledWith(1, "/api/time-entries/entry", expect.objectContaining(body));
		expect(patch.mock.calls[0][1]).not.toHaveProperty("user_id");
		expect(patch).toHaveBeenNthCalledWith(2, "/api/time-entries/entry", expect.objectContaining({ ...body, user_id: "new-owner" }));
		expect(notify).toHaveBeenCalledWith("Zeiteintrag aktualisiert", "positive", 2000);
	});

	it("updates only the comment, role and times on a draft, with the version", async () => {
		const harness = setup();
		expect(await requests(harness).updateDraft.run()).toEqual({ ok: true });
		expect(harness.patch).toHaveBeenCalledWith("/api/time-entries/entry", {
			id: "entry",
			comment: "",
			role_id: null,
			start_time: new Date(2026, 11, 10, 9).toISOString(),
			end_time: new Date(2026, 11, 10, 10).toISOString(),
			duration: 3600,
			expectedUpdatedAt: entry.updated_at,
		});
	});

	it("returns the edit conflict without refreshing a still-open form", async () => {
		const harness = setup();
		harness.patch.mockRejectedValue(new ApiError(409, "Stale", null));
		expect(await requests(harness).update.run()).toEqual({ ok: false, error: "Dieser Eintrag wurde von einem anderen Benutzer geändert." });
		expect(harness.notify).toHaveBeenCalledWith("Konflikt erkannt", "negative", 3000);
		expect(harness.refreshLists).not.toHaveBeenCalled();
	});

	it.each([false, true])("offers undo and handles restoration (failure: %s)", async (fail) => {
		const { commands, remove, post, notify, refreshLists } = setup();
		remove.mockResolvedValue({ undoToken: "token" });
		if (fail) post.mockRejectedValue(new ApiError(403, "Forbidden", null));

		expect(await commands.remove(entry)).toEqual({ ok: true });
		expect(remove).toHaveBeenCalledWith("/api/time-entries/entry");
		expect(notify).toHaveBeenCalledWith("Eintrag gelöscht", "warning", 10_000, expect.objectContaining({ actionLabel: "Rückgängig" }));
		expect(refreshLists).toHaveBeenCalledOnce();
		const action = notify.mock.calls[0][3];
		if (!action) throw new Error("Missing undo action");
		await action.onAction();
		expect(post).toHaveBeenCalledWith("/api/time-entries/entry/undo", { undoToken: "token" });
		expect(notify).toHaveBeenLastCalledWith(...(fail ? (["Fehler beim Wiederherstellen", "negative", 2000] as const) : (["Eintrag wiederhergestellt", "positive", 2000] as const)));
		expect(refreshLists).toHaveBeenCalledTimes(fail ? 1 : 2);
	});

	it("keeps a selected task when creating a manual draft without a role", async () => {
		const { commands, post, notify } = setup();

		expect(await commands.createManual({ form, task, ownerId: "owner", asDraft: true })).toEqual({ ok: true });
		expect(post).toHaveBeenCalledWith("/api/time-entries/manual", expect.objectContaining({ ...task, taskName: "Task", asDraft: true }));
		expect(notify).toHaveBeenCalledWith("Entwurf gespeichert.", "positive", 2000);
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

	it.each([
		["23:00", "01:00", "02:00", "Ein Zeiteintrag darf nicht über Mitternacht gehen."],
		["14:00", "13:00", "00:00", "Die Endzeit muss nach der Startzeit liegen."],
		["23:00", "00:00", "25:00", "Ein Zeiteintrag darf nicht über Mitternacht gehen."],
	])("rejects a manual entry from %s to %s (%s) without a request", async (startTime, endTime, duration, error) => {
		const { commands, post } = setup();

		expect(
			await commands.createManual({
				form: { date: new Date(2026, 11, 10), startTime, endTime, duration, comment: "" },
				asDraft: true,
				ownerId: "owner",
			}),
		).toEqual({ ok: false, error });
		expect(post).not.toHaveBeenCalled();
	});

	it("saves an unchanged legacy overnight entry with its stored times and rejects changed times", async () => {
		const { commands, patch } = setup();
		const legacy: TimeEntry = { ...entry, start_time: new Date(2026, 11, 10, 23).toISOString(), end_time: new Date(2026, 11, 11, 1).toISOString(), duration: 7200 };
		const stored = entryFormValues(legacy);

		expect(await commands.update(legacy, { form: { ...stored, comment: "Nur Kommentar" }, task, roleId: "role" })).toEqual({ ok: true });
		expect(patch).toHaveBeenCalledWith(
			"/api/time-entries/entry",
			expect.objectContaining({
				comment: "Nur Kommentar",
				start_time: legacy.start_time,
				end_time: legacy.end_time,
				duration: 7200,
			}),
		);

		expect(await commands.update(legacy, { form: { ...stored, endTime: "02:00", duration: "03:00" }, task, roleId: "role" })).toEqual({
			ok: false,
			error: "Ein Zeiteintrag darf nicht über Mitternacht gehen.",
		});
		expect(patch).toHaveBeenCalledOnce();
	});

	it("rejects a move across local midnight with a toast and without a request", async () => {
		const { commands, patch, notify, refreshLists } = setup();

		expect(await commands.reschedule(entry, new Date(2026, 11, 10, 23), new Date(2026, 11, 11, 1))).toEqual({
			ok: false,
			error: "Ein Zeiteintrag darf nicht über Mitternacht gehen.",
		});
		expect(patch).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith("Ein Zeiteintrag darf nicht über Mitternacht gehen.", "negative", 3000);
		expect(refreshLists).not.toHaveBeenCalled();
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
