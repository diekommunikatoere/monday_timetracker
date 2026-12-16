import { describe, expect, it } from "vitest";

import { resolveStartPath } from "./dashboard-paths";

describe("resolveStartPath", () => {
	it("restores a saved Abrechnung path", () => {
		expect(resolveStartPath("/dashboards/analytics/abrechnung", { isAdmin: false, permissions: [] })).toBe("/dashboards/analytics/abrechnung");
	});

	it("falls back to /dashboards for Auswertung without permission", () => {
		expect(resolveStartPath("/dashboards/analytics/auswertung", { isAdmin: false, permissions: [] })).toBe("/dashboards");
	});

	it("restores Auswertung for an admin", () => {
		expect(resolveStartPath("/dashboards/analytics/auswertung", { isAdmin: true, permissions: [] })).toBe("/dashboards/analytics/auswertung");
	});

	it("restores Auswertung with the analytics.auswertung permission", () => {
		expect(resolveStartPath("/dashboards/analytics/auswertung", { isAdmin: false, permissions: ["analytics.auswertung"] })).toBe("/dashboards/analytics/auswertung");
	});

	it("falls back to /dashboards for a garbage value", () => {
		expect(resolveStartPath("/admin", { isAdmin: true, permissions: [] })).toBe("/dashboards");
		expect(resolveStartPath(42, { isAdmin: false, permissions: [] })).toBe("/dashboards");
		expect(resolveStartPath(undefined, { isAdmin: false, permissions: [] })).toBe("/dashboards");
	});
});
