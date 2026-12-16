import { expect, screen, waitFor } from "storybook/test";

import AuswertungToolbar from "@/components/dashboard/analytics/AuswertungToolbar";
import { startOfISOWeek } from "@/lib/time/calculations";
import { EMPTY_AUSWERTUNG_FILTERS, useAuswertungStore } from "@/stores/auswertungStore";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/** Seeds the selected week; no session exists in Storybook, so nothing is fetched. */
function seedWeek(weekStart: Date) {
	return () => {
		useAuswertungStore.setState({ weekStart, filters: EMPTY_AUSWERTUNG_FILTERS });
		return () => useAuswertungStore.setState({ weekStart: null, filters: EMPTY_AUSWERTUNG_FILTERS });
	};
}

const meta = {
	component: AuswertungToolbar,
	tags: ["autodocs"],
	parameters: { viewport: { defaultViewport: "mondayDashboard" } },
} satisfies Meta<typeof AuswertungToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A past week: the week picker jumps to another whole week, and "Diese Woche" is enabled. */
export const PastWeek: Story = {
	beforeEach: seedWeek(new Date(2025, 11, 1)),
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.getByText("KW 49 · 01.12. – 07.12.2025")).toBeVisible();
		await expect(canvas.getByRole("button", { name: "Diese Woche" })).toBeEnabled();

		await userEvent.click(canvas.getByRole("button", { name: "Woche wählen" }));
		// The popover renders in a portal, outside the story canvas. Week numbers are buttons
		// labeled with the week's first and last day (German locale from the app-wide DatesProvider).
		await userEvent.click(await screen.findByRole("button", { name: "8 Dezember 2025 – 14 Dezember 2025" }));

		await expect(useAuswertungStore.getState().weekStart).toEqual(new Date(2025, 11, 8));
		await expect(canvas.getByText("KW 50 · 08.12. – 14.12.2025")).toBeVisible();
		await waitFor(() => expect(screen.queryByRole("button", { name: "8 Dezember 2025 – 14 Dezember 2025" })).not.toBeInTheDocument());
	},
};

/** The current week: "Diese Woche" is disabled, ◀ / ▶ step one week. */
export const CurrentWeek: Story = {
	beforeEach: () => seedWeek(startOfISOWeek(new Date()))(),
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.getByRole("button", { name: "Diese Woche" })).toBeDisabled();

		await userEvent.click(canvas.getByRole("button", { name: "Vorherige Woche" }));

		await expect(canvas.getByRole("button", { name: "Diese Woche" })).toBeEnabled();
	},
};
