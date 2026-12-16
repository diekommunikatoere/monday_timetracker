import { describe, expect, it } from "vitest";

import { calculateDurationBetweenTimes, startDayOf } from "./calculations";

describe("time-entry days", () => {
	it("starts the previous day when an hour ends at 00:30", () => {
		expect(startDayOf(new Date(2026, 11, 11), "23:30", "00:30")).toEqual(new Date(2026, 11, 10));
	});

	it("keeps the start on the same day when the clocks do not wrap", () => {
		const day = new Date(2026, 11, 11);
		expect(startDayOf(day, "09:00", "10:00")).toEqual(day);
	});
});

describe("calculateDurationBetweenTimes", () => {
	it("returns 0 when the end is before the start instead of wrapping to the next day", () => {
		expect(calculateDurationBetweenTimes("14:00", "13:00")).toBe(0);
	});

	it("returns the seconds between two times on the same day", () => {
		expect(calculateDurationBetweenTimes("09:15", "10:45")).toBe(5400);
	});
});
