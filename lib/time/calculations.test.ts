import { describe, expect, it } from "vitest";

import { calculateDurationBetweenTimes, formatLocalDay, getISOWeek, parseLocalDay, startDayOf, startOfISOWeek } from "./calculations";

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

describe("parseLocalDay", () => {
	it("returns local midnight instead of UTC midnight", () => {
		expect(parseLocalDay("2026-12-14")).toEqual(new Date(2026, 11, 14));
	});

	it("returns local midnight on the day the clocks go forward", () => {
		expect(parseLocalDay("2026-03-29")).toEqual(new Date(2026, 2, 29));
	});

	it("returns local midnight on the day the clocks go back", () => {
		expect(parseLocalDay("2026-10-25")).toEqual(new Date(2026, 9, 25));
	});
});

describe("formatLocalDay", () => {
	it("formats the local calendar day, not the UTC one", () => {
		expect(formatLocalDay(new Date(2026, 11, 14, 0, 30))).toBe("2026-12-14");
	});
});

describe("ISO weeks", () => {
	it("counts 2026-12-31 as week 53 of 2026", () => {
		expect(getISOWeek(new Date(2026, 11, 31))).toEqual({ week: 53, year: 2026 });
	});

	it("counts 2027-01-01 as week 53 of 2026", () => {
		expect(getISOWeek(new Date(2027, 0, 1))).toEqual({ week: 53, year: 2026 });
	});

	it("counts 2027-01-04 as week 1 of 2027", () => {
		expect(getISOWeek(new Date(2027, 0, 4))).toEqual({ week: 1, year: 2027 });
	});

	it("starts a Sunday's week on the preceding Monday", () => {
		expect(startOfISOWeek(new Date(2026, 11, 20, 15, 0))).toEqual(new Date(2026, 11, 14));
	});
});
