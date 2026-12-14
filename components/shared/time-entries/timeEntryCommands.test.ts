import { describe, expect, it, vi } from "vitest";

import { createTimeEntryCommands } from "./timeEntryCommands";

import type { ApiClient } from "@/lib/api-client/client";

function setup() {
	const post = vi.fn<ApiClient["post"]>();
	const patch = vi.fn<ApiClient["patch"]>();
	const remove = vi.fn<ApiClient["delete"]>();
	const notify = vi.fn();
	const refreshLists = vi.fn();
	const commands = createTimeEntryCommands({
		api: { post, patch, delete: remove, get: vi.fn(), put: vi.fn(), hasSession: () => true },
		notify,
		refreshLists,
	});
	return { commands, post, patch, remove, notify, refreshLists };
}

describe("time-entry commands", () => {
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
