import { expect, screen, waitFor } from "storybook/test";

import AbrechnungToolbar from "@/components/dashboard/analytics/AbrechnungToolbar";
import { EMPTY_ABRECHNUNG_FILTERS, useAbrechnungStore, type AbrechnungFilters } from "@/stores/abrechnungStore";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/** Seeds the toolbar's filters; no session exists in Storybook, so nothing is fetched. */
function seedFilters(filters: Partial<AbrechnungFilters> = {}) {
	return () => {
		useAbrechnungStore.setState({ filters: { ...EMPTY_ABRECHNUNG_FILTERS, ...filters } });
		return () => useAbrechnungStore.setState({ filters: EMPTY_ABRECHNUNG_FILTERS });
	};
}

const meta = {
	component: AbrechnungToolbar,
	tags: ["autodocs"],
	args: {
		boardOptions: [
			{ id: "retainer", name: "Retainer" },
			{ id: "wartung", name: "Wartung" },
		],
		statusOptions: [
			{ id: "Abgerechnet", name: "Abgerechnet" },
			{ id: "Offen", name: "Offen" },
			{ id: "Pausiert", name: "Pausiert" },
		],
		linkedStatusOptions: [
			{ id: "Fertig", name: "Fertig" },
			{ id: "In Arbeit", name: "In Arbeit" },
			{ id: "Wartet", name: "Wartet" },
		],
	},
	parameters: { viewport: { defaultViewport: "mondayDashboard" } },
} satisfies Meta<typeof AbrechnungToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	beforeEach: seedFilters(),
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.queryByRole("button", { name: "Filter zurücksetzen" })).not.toBeInTheDocument();

		await userEvent.click(canvas.getByRole("button", { name: "Filter einblenden" }));
		await userEvent.click(await canvas.findByRole("combobox", { name: "Budget-Status" }));
		// The dropdown renders in a portal, outside the story canvas.
		await userEvent.click(await screen.findByRole("option", { name: "Offen" }));
		await userEvent.click(await screen.findByRole("option", { name: "Abgerechnet" }));

		await expect(useAbrechnungStore.getState().filters.status).toEqual(["Offen", "Abgerechnet"]);
		await expect(canvas.getByRole("button", { name: "Filter zurücksetzen" })).toBeVisible();
	},
};

export const WithStatusFilters: Story = {
	beforeEach: seedFilters({ status: ["Offen", "Pausiert"], linkedStatus: ["In Arbeit"] }),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Filter einblenden" }));
		// The filter row expands with a transition.
		await waitFor(() => expect(canvas.getByText("Pausiert")).toBeVisible());
		await expect(canvas.getByText("In Arbeit")).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "Filter zurücksetzen" }));

		await expect(useAbrechnungStore.getState().filters.status).toEqual([]);
		await expect(useAbrechnungStore.getState().filters.linkedStatus).toEqual([]);
		await expect(canvas.queryByText("Pausiert")).not.toBeInTheDocument();
	},
};
