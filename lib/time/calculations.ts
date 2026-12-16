// lib/time/calculations.ts
// Client-side time utilities for converting between HH:MM wall-clock strings,
// seconds, and calendar dates. All times are in the user's local timezone —
// there is no server-side timezone conversion in this app.

import dayjs from "dayjs";

/**
 * Returns the current local wall-clock time as an `"HH:MM"` string.
 *
 * Uses `Date` from the browser/Node environment, so the result is in the
 * **user's local timezone**. Seconds are truncated (not rounded).
 *
 * @returns A zero-padded 24-hour time string, e.g. `"09:05"` or `"23:47"`.
 */
export const getCurrentTimeString = (): string => {
	const now = new Date();
	return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
};

/**
 * Formats a `Date` as a local `"HH:MM"` string using the environment's
 * local timezone (identical logic to {@link getCurrentTimeString} but accepts
 * an arbitrary date).
 *
 * Seconds are truncated. Use {@link secondsToDuration} when you need a
 * duration rather than a wall-clock moment.
 *
 * @param date - Any `Date` instance; its local hours and minutes are used.
 * @returns Zero-padded 24-hour time string, e.g. `"14:30"`.
 */
export const formatTimeString = (date: Date): string => {
	return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

/**
 * Adds a duration (in seconds) to a `"HH:MM"` wall-clock string and returns
 * the resulting time as a new `"HH:MM"` string.
 *
 * The result wraps around midnight modulo 24 hours — adding 2 hours to
 * `"23:00"` yields `"01:00"`, not `"25:00"`. Sub-minute seconds are
 * **truncated**, not rounded (only whole minutes are added).
 *
 * @param timeStr - Base time in `"HH:MM"` format (24-hour, local).
 * @param seconds - Duration to add, in **seconds** (e.g. `3600` for 1 hour).
 * @returns Resulting time in `"HH:MM"` format, wrapping at 24 hours.
 */
export const addSecondsToTimeString = (timeStr: string, seconds: number): string => {
	const [hours, minutes] = timeStr.split(":").map(Number);
	const totalMinutes = (hours || 0) * 60 + (minutes || 0) + Math.floor(seconds / 60);
	const newHours = Math.floor(totalMinutes / 60) % 24; // Wrap around at 24 hours
	const newMinutes = totalMinutes % 60;
	return `${String(newHours).padStart(2, "0")}:${String(newMinutes).padStart(2, "0")}`;
};

/**
 * Subtracts a duration (in seconds) from a `"HH:MM"` wall-clock string and
 * returns the resulting time as a new `"HH:MM"` string.
 *
 * The result wraps backwards through midnight — subtracting 2 hours from
 * `"01:00"` yields `"23:00"`. Sub-minute seconds are **truncated** (only
 * whole minutes are subtracted).
 *
 * @param timeStr - Base time in `"HH:MM"` format (24-hour, local).
 * @param seconds - Duration to subtract, in **seconds**.
 * @returns Resulting time in `"HH:MM"` format, wrapping at 00:00.
 */
export const subtractSecondsFromTimeString = (timeStr: string, seconds: number): string => {
	const [hours, minutes] = timeStr.split(":").map(Number);
	let totalMinutes = (hours || 0) * 60 + (minutes || 0) - Math.floor(seconds / 60);
	if (totalMinutes < 0) {
		totalMinutes += 24 * 60; // Wrap around for previous day
	}
	const newHours = Math.floor(totalMinutes / 60) % 24;
	const newMinutes = totalMinutes % 60;
	return `${String(newHours).padStart(2, "0")}:${String(newMinutes).padStart(2, "0")}`;
};

/**
 * Calculates the elapsed duration between two `"HH:MM"` wall-clock strings
 * and returns it in **seconds**.
 *
 * Both times are on the same day: time entries may not cross midnight, so an
 * `endTime` at or before `startTime` does **not** wrap to the next day and
 * yields `0` (the form then shows the time-window error).
 *
 * @param startTime - Entry start time in `"HH:MM"` format.
 * @param endTime   - Entry end time in `"HH:MM"` format.
 * @returns Elapsed duration in **seconds**; `0` when `endTime <= startTime`.
 */
export const calculateDurationBetweenTimes = (startTime: string, endTime: string): number => {
	const [startHours, startMinutes] = startTime.split(":").map(Number);
	const [endHours, endMinutes] = endTime.split(":").map(Number);

	const startTotalMinutes = (startHours || 0) * 60 + (startMinutes || 0);
	const endTotalMinutes = (endHours || 0) * 60 + (endMinutes || 0);

	return Math.max(0, endTotalMinutes - startTotalMinutes) * 60; // Return seconds
};

function shiftDay(day: Date, offset: number): Date {
	const result = new Date(day);
	result.setDate(result.getDate() + offset);
	return result;
}

export function startDayOf(endDay: Date, startTime: string, endTime: string): Date {
	return endTime < startTime ? shiftDay(endDay, -1) : endDay;
}

/**
 * Parses a duration string in `"HH:MM"` format and converts it to **seconds**.
 *
 * Treats the input as a duration (not a wall-clock time), so values above
 * `"23:59"` are valid — `"48:30"` → 174 600 s. Missing or non-numeric
 * components default to `0` via `|| 0`.
 *
 * @param timeStr - Duration string in `"HH:MM"` format.
 * @returns Total duration in **seconds**.
 */
export const durationToSeconds = (timeStr: string): number => {
	const [hours, minutes] = timeStr.split(":").map(Number);
	return (hours || 0) * 3600 + (minutes || 0) * 60;
};

/**
 * Rounds any positive duration in **seconds** up to the next whole minute:
 * `0 → 0`, `1–60 → 60`, `61–120 → 120`, …
 *
 * Used when parking or finalizing a timer so sub-minute remainders always
 * round up to whole minutes matching the `HH:MM` time-entry inputs.
 *
 * @param seconds - Duration in **seconds**.
 * @returns Duration in **seconds**, always a non-negative multiple of `60`.
 */
export const ceilToMinute = (seconds: number): number => {
	if (seconds <= 0) return 0;
	return Math.ceil(seconds / 60) * 60;
};

/**
 * Converts a duration in **seconds** to a zero-padded `"HH:MM"` string.
 *
 * Hours are not capped — `90000` s → `"25:00"`. Use this for duration
 * display (time-entry fields) rather than wall-clock display; for wall-clock
 * strings use {@link formatTimeString} or {@link getCurrentTimeString}.
 *
 * Inverse of {@link durationToSeconds}.
 *
 * @param seconds - Duration in **seconds** (non-negative integer expected).
 * @returns Duration string in `"HH:MM"` format.
 */
export const secondsToDuration = (seconds: number): string => {
	const hours = Math.floor(seconds / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

/**
 * Midnight of the given local day — the inclusive lower bound of a date-range
 * filter. Shared by `useFilteredTimeEntries` (client-side filtering) and
 * `abrechnungStore` (server-side rollup range), so both interpret a picked
 * "start day" identically.
 *
 * @param date - Any `Date`; only its local calendar day is used.
 * @returns A new `Date` at `00:00:00.000` local time on that day.
 */
export const startOfDay = (date: Date): Date => {
	const d = new Date(date);
	d.setHours(0, 0, 0, 0);
	return d;
};

/**
 * Parses a `"YYYY-MM-DD"` day string (the value format of Mantine's date
 * pickers) as **local** midnight of that day.
 *
 * Use this instead of `new Date("YYYY-MM-DD")`, which parses date-only ISO
 * strings as UTC midnight and so lands on the previous day west of UTC.
 *
 * @param day - A calendar day in `"YYYY-MM-DD"` format.
 * @returns A new `Date` at `00:00:00.000` local time on that day.
 */
export const parseLocalDay = (day: string): Date => dayjs(day).toDate();

/**
 * Formats a `Date` as its local calendar day in `"YYYY-MM-DD"` format, the
 * value format of Mantine's date pickers. Inverse of {@link parseLocalDay}.
 *
 * @param date - Any `Date`; only its local calendar day is used.
 * @returns The local day, e.g. `"2026-12-14"`.
 */
export const formatLocalDay = (date: Date): string => dayjs(date).format("YYYY-MM-DD");

/**
 * The last instant of the given local day — the inclusive upper bound of a
 * date-range filter. See {@link startOfDay}.
 *
 * @param date - Any `Date`; only its local calendar day is used.
 * @returns A new `Date` at `23:59:59.999` local time on that day.
 */
export const endOfDay = (date: Date): Date => {
	const d = new Date(date);
	d.setHours(23, 59, 59, 999);
	return d;
};

/**
 * Monday 00:00:00.000 local time of the ISO week containing `date` — the
 * inclusive lower bound of a work-week filter. Used by `auswertungStore` to
 * turn the selected week into a server-side rollup range (see
 * `get_users_time_by_role` in `supabase/migrations/041_users_time_by_role.sql`).
 *
 * ISO weeks start on Monday, matching German convention and the
 * week numbering of the Auswertung `WeekPicker`.
 *
 * @param date - Any `Date`; only its local calendar day is used.
 * @returns A new `Date` at `00:00:00.000` local time on that week's Monday.
 */
export const startOfISOWeek = (date: Date): Date => {
	const d = startOfDay(date);
	const isoDayIndex = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
	d.setDate(d.getDate() - isoDayIndex);
	return d;
};

/**
 * The last instant of the ISO week containing `date` — the inclusive upper
 * bound of a work-week filter. See {@link startOfISOWeek}.
 *
 * @param date - Any `Date`; only its local calendar day is used.
 * @returns A new `Date` at `23:59:59.999` local time on that week's Sunday.
 */
export const endOfISOWeek = (date: Date): Date => {
	const monday = startOfISOWeek(date);
	const sunday = new Date(monday);
	sunday.setDate(sunday.getDate() + 6);
	return endOfDay(sunday);
};

/**
 * Adds (or, with a negative count, subtracts) whole weeks to a date. Used by
 * the Auswertung toolbar's ◀ / ▶ week stepper.
 *
 * @param date  - The base date.
 * @param weeks - Number of weeks to add; negative steps backwards.
 * @returns A new `Date` shifted by `weeks * 7` days.
 */
export const addWeeks = (date: Date, weeks: number): Date => {
	const d = new Date(date);
	d.setDate(d.getDate() + weeks * 7);
	return d;
};

/**
 * ISO 8601 week number and week-year for `date` (the "KW 31" label convention).
 * Uses the standard Thursday method: shift to the Thursday of the same ISO
 * week, then count weeks from that year's first Thursday. The returned `year`
 * can differ from `date.getFullYear()` for dates in the first/last days of
 * January/December that belong to an adjacent ISO week-year.
 *
 * @param date - Any `Date`.
 * @returns `{ week, year }` — `week` is 1–53, `year` is the ISO week-year.
 */
export const getISOWeek = (date: Date): { week: number; year: number } => {
	const d = startOfDay(date);
	const isoDayIndex = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
	d.setDate(d.getDate() - isoDayIndex + 3); // Thursday of this ISO week
	const isoYearStart = new Date(d.getFullYear(), 0, 1);
	const week = Math.ceil(((d.getTime() - isoYearStart.getTime()) / 86400000 + 1) / 7);
	return { week, year: d.getFullYear() };
};
