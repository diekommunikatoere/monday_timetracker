import { describe, expect, it } from "vitest";

import { endDayOf, startDayOf } from "./calculations";

describe("time-entry days", () => {
	it("starts the previous day when an hour ends at 00:30", () => {
		const end = new Date(2026, 11, 11);
		const start = startDayOf(end, "23:30", "00:30");

		expect(start).toEqual(new Date(2026, 11, 10));
		expect(endDayOf(start, "23:30", "00:30")).toEqual(end);
		expect(end).toEqual(new Date(2026, 11, 11));
	});

	it("keeps both boundaries on the same day when the clocks do not wrap", () => {
		const day = new Date(2026, 11, 11);
		expect(startDayOf(day, "09:00", "10:00")).toEqual(day);
		expect(endDayOf(day, "09:00", "10:00")).toEqual(day);
	});
});
