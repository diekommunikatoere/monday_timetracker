import { describe, expect, it } from "vitest";

import { createAuswertungLoader, type AuswertungProfile } from "./loader";

import type { GetUsersTimeByRoleResult } from "@/types/database";

const RANGE = { startDate: "2026-12-07T00:00:00.000Z", endDate: "2026-12-13T23:59:59.999Z" };

function profile(overrides: Partial<AuswertungProfile> = {}): AuswertungProfile {
	return { id: "u1", name: "Ada", photo_urls: null, is_active: true, ...overrides };
}

function row(overrides: Partial<GetUsersTimeByRoleResult> = {}): GetUsersTimeByRoleResult {
	return {
		user_id: "u1",
		role_id: "r-dev",
		role_name: "Entwicklung",
		role_color_hex: "#00f",
		hourly_rate: 100,
		is_draft: false,
		total_seconds: 3600,
		entry_count: 1,
		...overrides,
	};
}

function loaderWith(profiles: AuswertungProfile[], rows: GetUsersTimeByRoleResult[]) {
	return createAuswertungLoader({
		listProfiles: async () => profiles,
		usersTimeByRole: async () => rows,
	});
}

describe("createAuswertungLoader", () => {
	it("puts drafts in draftSeconds and counts them in totalSeconds", async () => {
		const load = loaderWith([profile()], [row({ total_seconds: 3600 }), row({ is_draft: true, total_seconds: 1800 })]);

		const [ada] = await load(RANGE);

		expect(ada.billableSeconds).toBe(3600);
		expect(ada.nonBillableSeconds).toBe(0);
		expect(ada.draftSeconds).toBe(1800);
		expect(ada.totalSeconds).toBe(5400);
	});

	it("counts legacy role-less finalized time as nonBillable", async () => {
		const load = loaderWith([profile()], [row({ role_id: null, role_name: null, role_color_hex: null, hourly_rate: null, total_seconds: 900 })]);

		const [ada] = await load(RANGE);

		expect(ada.nonBillableSeconds).toBe(900);
		expect(ada.draftSeconds).toBe(0);
		expect(ada.totalSeconds).toBe(900);
		expect(ada.byRole).toEqual([{ roleId: null, roleName: "Ohne Rolle", rateClass: "nonBillable", hourlyRate: 0, totalSeconds: 900, entryCount: 1, colorHex: undefined }]);
	});

	it('names role-less drafts "Ohne Rolle" inside the drafts group', async () => {
		const load = loaderWith([profile()], [row({ is_draft: true, role_id: null, role_name: null, role_color_hex: null, hourly_rate: null, total_seconds: 600 })]);

		const [ada] = await load(RANGE);

		expect(ada.byRole).toEqual([{ roleId: null, roleName: "Ohne Rolle", rateClass: "draft", hourlyRate: 0, totalSeconds: 600, entryCount: 1, colorHex: undefined }]);
		expect(ada.draftSeconds).toBe(600);
	});

	it("zero-fills users without time, in profile order", async () => {
		const load = loaderWith([profile({ id: "u1", name: "Ada" }), profile({ id: "u2", name: null, is_active: false, photo_urls: { thumb_small: "https://x/a.png" } })], [row({ user_id: "u1" })]);

		const users = await load(RANGE);

		expect(users.map((u) => u.userId)).toEqual(["u1", "u2"]);
		expect(users[1]).toEqual({
			userId: "u2",
			name: "Unbekannt",
			photoUrl: "https://x/a.png",
			isActive: false,
			billableSeconds: 0,
			nonBillableSeconds: 0,
			draftSeconds: 0,
			totalSeconds: 0,
			byRole: [],
		});
	});

	it("sorts byRole by time, descending, with the right rateClass", async () => {
		const load = loaderWith(
			[profile()],
			[row({ role_id: "r-intern", role_name: "Intern", hourly_rate: 0, total_seconds: 1200 }), row({ role_id: "r-dev", role_name: "Entwicklung", hourly_rate: 100, total_seconds: 7200 }), row({ role_id: "r-dev", role_name: "Entwicklung", hourly_rate: 100, is_draft: true, total_seconds: 3000 })],
		);

		const [ada] = await load(RANGE);

		expect(ada.byRole.map((r) => [r.roleName, r.rateClass, r.totalSeconds])).toEqual([
			["Entwicklung", "billable", 7200],
			["Entwicklung", "draft", 3000],
			["Intern", "nonBillable", 1200],
		]);
		expect([ada.billableSeconds, ada.nonBillableSeconds, ada.draftSeconds, ada.totalSeconds]).toEqual([7200, 1200, 3000, 11400]);
	});

	it("passes the range to the time port", async () => {
		let received: unknown;
		const load = createAuswertungLoader({
			listProfiles: async () => [],
			usersTimeByRole: async (range) => {
				received = range;
				return [];
			},
		});

		await load(RANGE);

		expect(received).toEqual({ startDate: "2026-12-07T00:00:00.000Z", endDate: "2026-12-13T23:59:59.999Z" });
	});
});
