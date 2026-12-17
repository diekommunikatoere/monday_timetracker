import { describe, expect, it } from "vitest";

import { diffProfileUpdates } from "./profile-updates";

import type { Database } from "@/types/database";

type UserProfile = Database["public"]["Tables"]["user_profiles"]["Row"];

const existing: UserProfile = {
	id: "00000000-0000-0000-0000-000000000001",
	monday_user_id: "1",
	monday_account_id: "9",
	email: "a@example.com",
	name: "Ada",
	team_ids: ["10", "20"],
	is_active: true,
	created_at: "2026-01-01T00:00:00Z",
	updated_at: "2026-01-01T00:00:00Z",
	photo_urls: { thumb: "t.png", original: "o.png" },
	theme: null,
	is_admin: false,
};

describe("diffProfileUpdates", () => {
	it("returns nothing when every incoming field matches", () => {
		expect(diffProfileUpdates(existing, { email: "a@example.com", name: "Ada", teamIds: ["10", "20"], photoUrls: { original: "o.png", thumb: "t.png" }, isAdmin: false })).toEqual({});
	});

	it("returns nothing when monday sends nothing", () => {
		expect(diffProfileUpdates(existing, {})).toEqual({});
	});

	it("never clears email, name or photos with empty values", () => {
		expect(diffProfileUpdates(existing, { email: "", name: "", photoUrls: null })).toEqual({});
	});

	it("returns only the fields that changed", () => {
		expect(diffProfileUpdates(existing, { email: "b@example.com", name: "Ada", isAdmin: true })).toEqual({ email: "b@example.com", is_admin: true });
	});

	it("treats team ids as an ordered string array and normalizes with String()", () => {
		expect(diffProfileUpdates(existing, { teamIds: ["10", "20"] })).toEqual({});
		expect(diffProfileUpdates(existing, { teamIds: [10, 20] as unknown as string[] })).toEqual({});
		expect(diffProfileUpdates(existing, { teamIds: ["20", "10"] })).toEqual({ team_ids: ["20", "10"] });
		expect(diffProfileUpdates(existing, { teamIds: [] })).toEqual({ team_ids: [] });
	});

	it("updates team ids when none are stored", () => {
		expect(diffProfileUpdates({ ...existing, team_ids: null }, { teamIds: ["10"] })).toEqual({ team_ids: ["10"] });
	});

	it("compares photo urls ignoring key order, nested too", () => {
		const nested = { ...existing, photo_urls: { a: { x: 1, y: 2 }, b: [1, 2] } };
		expect(diffProfileUpdates(nested, { photoUrls: { b: [1, 2], a: { y: 2, x: 1 } } })).toEqual({});
		expect(diffProfileUpdates(nested, { photoUrls: { a: { x: 1, y: 3 }, b: [1, 2] } })).toEqual({ photo_urls: { a: { x: 1, y: 3 }, b: [1, 2] } });
	});

	it("updates photo urls when none are stored", () => {
		expect(diffProfileUpdates({ ...existing, photo_urls: null }, { photoUrls: { thumb: "t.png" } })).toEqual({ photo_urls: { thumb: "t.png" } });
	});

	it("handles a null is_admin in the stored row", () => {
		expect(diffProfileUpdates({ ...existing, is_admin: null }, { isAdmin: false })).toEqual({ is_admin: false });
	});
});
