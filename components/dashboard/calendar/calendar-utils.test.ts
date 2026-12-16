import { describe, expect, it } from "vitest";

import { filterEntriesForVisibleRange } from "./calendar-utils";

import type { TimeEntry } from "@/types/time-entry";

function entry(id: string, start_time: string, end_time: string): TimeEntry {
	return {
		id,
		user_id: "owner",
		task_name: "Task",
		start_time,
		end_time,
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
		created_at: start_time,
		updated_at: start_time,
	};
}

describe("filterEntriesForVisibleRange", () => {
	it("drops an entry whose end is before its start and keeps a normal one", () => {
		const normal = entry("normal", "2026-12-10T09:00:00Z", "2026-12-10T10:00:00Z");
		const inverted = entry("inverted", "2026-12-10T14:00:00Z", "2026-12-10T13:00:00Z");

		expect(filterEntriesForVisibleRange([normal, inverted], new Date("2026-12-07T00:00:00Z"), new Date("2026-12-13T23:59:59Z"))).toEqual([normal]);
	});
});
