import { describe, expect, it } from "vitest";

import { duplicatePrefill } from "./duplicateEntry";

import type { TimeEntry } from "@/types/time-entry";

const entry: TimeEntry = {
	id: "entry",
	user_id: "someone-else",
	task_name: "Subtask",
	start_time: "2026-12-03T08:15:00Z",
	end_time: "2026-12-03T10:00:00Z",
	duration: 6300,
	board_id: "board",
	board_name: "Board",
	item_id: "subtask",
	item_name: "Subtask",
	parent_item_id: "parent",
	parent_item_name: "Parent",
	role_id: "role",
	role_name: "Role",
	timer_state: "finalized",
	comment: "Abstimmung",
	synced_to_monday: true,
	created_at: "2026-12-03T10:00:00Z",
	updated_at: "2026-12-03T10:00:00Z",
};
const today = new Date(2026, 11, 16, 14, 30);

describe("duplicatePrefill", () => {
	it("dates the copy today and keeps times, duration, assignment and comment", () => {
		expect(duplicatePrefill(entry, today)).toEqual({
			date: new Date(2026, 11, 16, 14, 30),
			startTime: "09:15",
			endTime: "11:00",
			duration: "01:45",
			comment: "Abstimmung",
			taskSelection: { boardId: "board", boardName: "Board", itemId: "subtask", itemName: "Subtask", parentItemId: "parent", parentItemName: "Parent" },
			roleId: "role",
			asDraft: false,
		});
	});

	it("keeps a draft a draft, without assignment", () => {
		const draft: TimeEntry = { ...entry, timer_state: "parked", board_id: null, board_name: null, item_id: null, item_name: null, parent_item_id: null, parent_item_name: null, role_id: null, comment: null };

		expect(duplicatePrefill(draft, today)).toEqual({
			date: new Date(2026, 11, 16, 14, 30),
			startTime: "09:15",
			endTime: "11:00",
			duration: "01:45",
			comment: "",
			taskSelection: null,
			roleId: "",
			asDraft: true,
		});
	});
});
