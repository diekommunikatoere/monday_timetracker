import { expect, fn, screen } from "storybook/test";

import { CalendarEventContextMenu } from "@/components/dashboard/calendar/CalendarEventContextMenu";

import type { TimeEntry } from "@/types/time-entry";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const CURRENT_USER_ID = "user-anna";

const finalizedEntry: TimeEntry = {
	id: "entry-1",
	user_id: CURRENT_USER_ID,
	user_name: "Anna Schmidt",
	task_name: "Startseite umsetzen",
	start_time: "2026-12-10T08:00:00Z",
	end_time: "2026-12-10T09:30:00Z",
	duration: 5400,
	board_id: "board-1",
	board_name: "Website Relaunch",
	item_id: "item-1",
	item_name: "Startseite umsetzen",
	role_id: "role-1",
	role_name: "Entwicklung",
	timer_state: "finalized",
	comment: "Header und Navigation",
	synced_to_monday: true,
	created_at: "2026-12-10T09:30:00Z",
	updated_at: "2026-12-10T09:30:00Z",
};

const meta = {
	component: CalendarEventContextMenu,
	tags: ["autodocs"],
	parameters: { userStore: { supabaseUserId: CURRENT_USER_ID } },
	args: {
		entry: finalizedEntry,
		position: { x: 40, y: 40 },
		onClose: fn(),
		onEdit: fn(),
		onSaveDraft: fn(),
		onDuplicate: fn(),
		onDelete: fn(),
	},
} satisfies Meta<typeof CalendarEventContextMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Right-click on a finalized entry: "Duplizieren" copies it and closes the menu. */
export const FinalizedEntry: Story = {
	play: async ({ args, userEvent }) => {
		await expect(await screen.findByRole("menuitem", { name: "Bearbeiten" })).toBeInTheDocument();
		await expect(screen.queryByRole("menuitem", { name: "Zuweisen" })).toBeNull();
		await userEvent.click(screen.getByRole("menuitem", { name: "Duplizieren" }));
		await expect(args.onDuplicate).toHaveBeenCalledWith(finalizedEntry);
		await expect(args.onClose).toHaveBeenCalled();
	},
};

/** Right-click on a draft: "Zuweisen", "Bearbeiten", "Duplizieren" and "Löschen". */
export const Draft: Story = {
	args: { entry: { ...finalizedEntry, id: "entry-2", timer_state: "parked", synced_to_monday: false } },
	play: async () => {
		await expect(await screen.findByRole("menuitem", { name: "Zuweisen" })).toBeInTheDocument();
		await expect(screen.getByRole("menuitem", { name: "Duplizieren" })).toBeInTheDocument();
		await expect(screen.getByRole("menuitem", { name: "Löschen" })).toBeInTheDocument();
	},
};
