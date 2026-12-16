import { expect, fn, screen } from "storybook/test";

import { TimeEntryRowMenu } from "@/components/shared/time-entries/TimeEntryRowMenu";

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
	component: TimeEntryRowMenu<TimeEntry>,
	tags: ["autodocs"],
	parameters: { userStore: { supabaseUserId: CURRENT_USER_ID } },
	args: {
		entry: finalizedEntry,
		onEdit: fn(),
		onDelete: fn(),
		onSaveDraft: fn(),
		onDuplicate: fn(),
	},
} satisfies Meta<typeof TimeEntryRowMenu<TimeEntry>>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Own finalized entry: "Bearbeiten", "Duplizieren" and "Löschen". */
export const OwnFinalizedEntry: Story = {
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "Aktionen" }));
		await expect(await screen.findByRole("menuitem", { name: "Bearbeiten" })).toBeInTheDocument();
		await expect(screen.queryByRole("menuitem", { name: "Zuweisen" })).toBeNull();
		await expect(screen.getByRole("menuitem", { name: "Löschen" })).toBeInTheDocument();
		await userEvent.click(screen.getByRole("menuitem", { name: "Duplizieren" }));
		await expect(args.onDuplicate).toHaveBeenCalledWith(finalizedEntry);
	},
};

/** Own draft: "Zuweisen" comes first; a draft can be duplicated too. */
export const OwnDraft: Story = {
	args: { entry: { ...finalizedEntry, id: "entry-2", timer_state: "parked", synced_to_monday: false } },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "Aktionen" }));
		await expect(await screen.findByRole("menuitem", { name: "Zuweisen" })).toBeInTheDocument();
		await expect(screen.getByRole("menuitem", { name: "Duplizieren" })).toBeInTheDocument();
	},
};

/** Another user's entry without "manage others": only "Duplizieren", since the copy belongs to the current user. */
export const OtherUsersEntry: Story = {
	args: { entry: { ...finalizedEntry, id: "entry-3", user_id: "user-ben", user_name: "Ben Wagner" } },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "Aktionen" }));
		await expect(await screen.findByRole("menuitem", { name: "Duplizieren" })).toBeInTheDocument();
		await expect(screen.queryByRole("menuitem", { name: "Bearbeiten" })).toBeNull();
		await expect(screen.queryByRole("menuitem", { name: "Löschen" })).toBeNull();
		await expect(args.onEdit).not.toHaveBeenCalled();
	},
};

/** A live timer cannot be duplicated or edited here, only deleted. */
export const RunningTimer: Story = {
	args: { entry: { ...finalizedEntry, id: "entry-4", timer_state: "running" } },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "Aktionen" }));
		await expect(await screen.findByRole("menuitem", { name: "Löschen" })).toBeInTheDocument();
		await expect(screen.queryByRole("menuitem", { name: "Duplizieren" })).toBeNull();
		await expect(screen.queryByRole("menuitem", { name: "Bearbeiten" })).toBeNull();
	},
};
