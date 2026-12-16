import { expect } from "storybook/test";

import { AuswertungTable } from "@/components/dashboard/analytics/AuswertungTable";

import type { AuswertungUserRow } from "@/types/auswertung";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const ROWS: AuswertungUserRow[] = [
	{
		userId: "u-ada",
		name: "Ada Lovelace",
		photoUrl: null,
		isActive: true,
		billableSeconds: 108000,
		nonBillableSeconds: 14400,
		draftSeconds: 5400,
		totalSeconds: 127800,
		byRole: [
			{ roleId: "r-dev", roleName: "Entwicklung", rateClass: "billable", hourlyRate: 95, totalSeconds: 108000, entryCount: 12 },
			{ roleId: "r-intern", roleName: "Intern", rateClass: "nonBillable", hourlyRate: 0, totalSeconds: 14400, entryCount: 3 },
			{ roleId: "r-dev", roleName: "Entwicklung", rateClass: "draft", hourlyRate: 95, totalSeconds: 3600, entryCount: 1 },
			{ roleId: null, roleName: "Ohne Rolle", rateClass: "draft", hourlyRate: 0, totalSeconds: 1800, entryCount: 1 },
		],
	},
	{
		userId: "u-grace",
		name: "Grace Hopper",
		photoUrl: null,
		isActive: true,
		billableSeconds: 72000,
		nonBillableSeconds: 0,
		draftSeconds: 0,
		totalSeconds: 72000,
		byRole: [{ roleId: "r-design", roleName: "Design", rateClass: "billable", hourlyRate: 85, totalSeconds: 72000, entryCount: 8 }],
	},
	{
		userId: "u-alan",
		name: "Alan Turing",
		photoUrl: null,
		isActive: false,
		billableSeconds: 0,
		nonBillableSeconds: 0,
		draftSeconds: 0,
		totalSeconds: 0,
		byRole: [],
	},
];

const meta = {
	component: AuswertungTable,
	tags: ["autodocs"],
	args: { items: ROWS },
	parameters: { viewport: { defaultViewport: "mondayDashboard" } },
} satisfies Meta<typeof AuswertungTable>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Columns Mitarbeiter | Fakturierbar | Nicht fakturierbar | Entwürfe | Gesamt; Gesamt includes drafts. */
export const Default: Story = {
	play: async ({ canvas }) => {
		const rows = canvas.getAllByRole("row");
		const cellTexts = (row: HTMLElement) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent);

		await expect(cellTexts(rows[0])).toEqual(["Mitarbeiter", "Fakturierbar", "Nicht fakturierbar", "Entwürfe", "Gesamt"]);
		await expect(cellTexts(canvas.getByText("Ada Lovelace").closest("tr")!).slice(1)).toEqual(["30 h", "4 h", "1 h 30 m", "35 h 30 m"]);
		// Footer totals over all users.
		await expect(cellTexts(rows[rows.length - 1])).toEqual(["Gesamt", "50 h", "4 h", "1 h 30 m", "55 h 30 m"]);
	},
};

/** The drill-down groups an expanded user's roles into Fakturierbar / Nicht fakturierbar / Entwürfe. */
export const Expanded: Story = {
	play: async ({ canvas, userEvent }) => {
		const [firstToggle] = canvas.getAllByRole("button", { name: "Details anzeigen" });
		await userEvent.click(firstToggle);

		await expect(canvas.getByRole("button", { name: "Details ausblenden" })).toBeVisible();
		const draftsHeading = canvas.getAllByText("Entwürfe").find((el) => el.tagName === "P");
		await expect(draftsHeading).toBeVisible();
		await expect(canvas.getByText("Ohne Rolle")).toBeVisible();
	},
};

/** A user with no time in the week shows the empty drill-down message. */
export const ExpandedWithoutTime: Story = {
	play: async ({ canvas, userEvent }) => {
		const alanRow = canvas.getByText("Alan Turing").closest("tr")!;
		await userEvent.click(alanRow.querySelector("button")!);

		await expect(canvas.getByText("Keine Zeiteinträge in dieser Woche.")).toBeVisible();
	},
};

export const Loading: Story = {
	args: { items: [], loading: true },
};

export const Empty: Story = {
	args: { items: [] },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Keine Mitarbeiter gefunden.")).toBeVisible();
	},
};

export const ErrorState: Story = {
	name: "Error",
	args: { items: [], error: "Auswertung konnte nicht geladen werden" },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Fehler: Auswertung konnte nicht geladen werden")).toBeVisible();
	},
};
