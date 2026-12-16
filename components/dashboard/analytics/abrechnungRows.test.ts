import { describe, expect, it } from "vitest";

import { EMPTY_ABRECHNUNG_FILTERS, type AbrechnungFilters } from "@/stores/abrechnungStore";

import { buildAbrechnungIndex, deriveAbrechnungRows, hasActiveAbrechnungFilters } from "./abrechnungRows";

import type { AbrechnungBoard, AbrechnungBudgetItem, AbrechnungLinkedItem, AbrechnungThirdPartyItem } from "@/types/abrechnung";

function linked(name: string, status: string | null, totalSeconds = 3600): AbrechnungLinkedItem {
	return { id: name, name, itemUrl: "", board: { id: "jobs", name: "Jobs" }, totalSeconds, totalCost: totalSeconds / 36, byRole: [], status: { text: status, color: null } };
}

function thirdParty(name: string): AbrechnungThirdPartyItem {
	return { id: name, name, itemUrl: "", board: null, cost: 500, status: { text: null, color: null } };
}

function item(name: string, status: string | null, linkedItems: AbrechnungLinkedItem[], extra: Partial<AbrechnungBudgetItem> = {}): AbrechnungBudgetItem {
	const totalSeconds = linkedItems.reduce((sum, li) => sum + li.totalSeconds, 0);
	return {
		id: name,
		name,
		itemUrl: "",
		status: { text: status, color: null },
		budget: 1000,
		totalSeconds,
		totalCost: totalSeconds / 36,
		remainingBudget: 1000 - totalSeconds / 36,
		utilizationPercent: totalSeconds / 360,
		thirdPartyBudget: null,
		thirdPartyTotalCost: null,
		byRole: [],
		linkedItems,
		thirdPartyItems: [],
		...extra,
	};
}

const boards: AbrechnungBoard[] = [
	{
		boardId: "retainer",
		boardName: "Retainer",
		label: null,
		status: "active",
		items: [
			item("Website", "Offen", [linked("Relaunch", "In Arbeit"), linked("Hosting", "Fertig", 0)]),
			item("App", "Abgerechnet", [linked("Zeta", "Fertig"), linked("Alpha", "Fertig")]),
			item("Broschüre", "Pausiert", [linked("Druck", "Wartet", 0)], { thirdPartyItems: [thirdParty("Druckerei")], thirdPartyTotalCost: 500 }),
		],
	},
];

function names(filters: Partial<AbrechnungFilters>, input: AbrechnungBoard[] = boards): string[] {
	return deriveAbrechnungRows(buildAbrechnungIndex(input), input, { ...EMPTY_ABRECHNUNG_FILTERS, ...filters }).map((row) => row.name);
}

describe("deriveAbrechnungRows", () => {
	it("shows the union of two selected budget statuses", () => {
		expect(names({ status: ["Offen", "Abgerechnet"] })).toEqual(["App", "Website"]);
	});

	it("matches the project-status filter against any linked item", () => {
		expect(names({ linkedStatus: ["In Arbeit", "Wartet"] })).toEqual(["Broschüre", "Website"]);
	});

	it("hides zero-time projects and budget items when a period is set, including items with only Fremdleistungen", () => {
		const rows = deriveAbrechnungRows(buildAbrechnungIndex(boards), boards, { ...EMPTY_ABRECHNUNG_FILTERS, startDate: new Date(2026, 11, 1) });

		expect(rows.map((row) => [row.name, row.linkedItems.map((li) => li.name)])).toEqual([
			["App", ["Alpha", "Zeta"]],
			["Website", ["Relaunch"]],
		]);
	});

	it("matches the project-status filter only against projects left after the period filter", () => {
		expect(names({ endDate: new Date(2026, 11, 31), linkedStatus: ["Fertig"] })).toEqual(["App"]);
	});

	it("hides nothing without a period", () => {
		const rows = deriveAbrechnungRows(buildAbrechnungIndex(boards), boards, EMPTY_ABRECHNUNG_FILTERS);

		expect(rows.map((row) => [row.name, row.linkedItems.length])).toEqual([
			["App", 2],
			["Broschüre", 1],
			["Website", 2],
		]);
	});

	it("sorts rows by name and linked items by name", () => {
		const rows = deriveAbrechnungRows(buildAbrechnungIndex(boards), boards, EMPTY_ABRECHNUNG_FILTERS);

		expect(rows.map((row) => row.name)).toEqual(["App", "Broschüre", "Website"]);
		expect(rows[0].linkedItems.map((li) => li.name)).toEqual(["Alpha", "Zeta"]);
	});
});

describe("buildAbrechnungIndex", () => {
	it("lists budget and project statuses from the unfiltered boards, sorted", () => {
		const index = buildAbrechnungIndex(boards);

		expect(index.statusOptions.map((s) => s.id)).toEqual(["Abgerechnet", "Offen", "Pausiert"]);
		expect(index.linkedStatusOptions.map((s) => s.id)).toEqual(["Fertig", "In Arbeit", "Wartet"]);
	});
});

describe("hasActiveAbrechnungFilters", () => {
	it("is false for the empty filters", () => {
		expect(hasActiveAbrechnungFilters(EMPTY_ABRECHNUNG_FILTERS)).toBe(false);
	});

	it("is false for empty status arrays", () => {
		expect(hasActiveAbrechnungFilters({ ...EMPTY_ABRECHNUNG_FILTERS, status: [], linkedStatus: [] })).toBe(false);
	});

	it("is true when a budget status is selected", () => {
		expect(hasActiveAbrechnungFilters({ ...EMPTY_ABRECHNUNG_FILTERS, status: ["Offen"] })).toBe(true);
	});

	it("is true when a project status is selected", () => {
		expect(hasActiveAbrechnungFilters({ ...EMPTY_ABRECHNUNG_FILTERS, linkedStatus: ["Fertig"] })).toBe(true);
	});
});
