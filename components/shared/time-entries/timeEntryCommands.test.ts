import { describe, expect, it, vi } from "vitest";

import { createTimeEntryCommands } from "./timeEntryCommands";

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
