import { expect, fn } from "storybook/test";

import { TimeEntryFormFields } from "@/components/shared/time-entries/TimeEntryFormFields";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta = {
	component: TimeEntryFormFields,
	tags: ["autodocs"],
	args: {
		date: new Date(2026, 11, 10),
		onDateChange: fn(),
		startTime: "09:00",
		onStartTimeChange: fn(),
		endTime: "10:30",
		onEndTimeChange: fn(),
		duration: "01:30",
		onDurationChange: fn(),
		comment: "Abstimmung mit dem Kunden",
		onCommentChange: fn(),
		startLocked: false,
		endLocked: false,
		durationLocked: false,
		onStartLockToggle: fn(),
		onEndLockToggle: fn(),
		onDurationLockToggle: fn(),
	},
	render: (args) => (
		<div style={{ maxWidth: "560px" }}>
			<TimeEntryFormFields {...args} />
		</div>
	),
} satisfies Meta<typeof TimeEntryFormFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByLabelText("Endzeit")).not.toHaveAttribute("aria-invalid", "true");
	},
};

export const EndBeforeStart: Story = {
	args: {
		startTime: "14:00",
		endTime: "13:00",
		duration: "00:00",
		timeError: { field: "endTime", message: "Die Endzeit muss nach der Startzeit liegen." },
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Die Endzeit muss nach der Startzeit liegen.")).toBeVisible();
		await expect(canvas.getByLabelText("Endzeit")).toHaveAttribute("aria-invalid", "true");
	},
};

export const PastMidnight: Story = {
	args: {
		startTime: "23:00",
		endTime: "01:00",
		duration: "02:00",
		timeError: { field: "endTime", message: "Ein Zeiteintrag darf nicht über Mitternacht gehen." },
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Ein Zeiteintrag darf nicht über Mitternacht gehen.")).toBeVisible();
		await expect(canvas.getByLabelText("Endzeit")).toHaveAttribute("aria-invalid", "true");
	},
};

export const NoDuration: Story = {
	args: {
		startTime: "09:00",
		endTime: "09:00",
		duration: "00:00",
		timeError: { field: "duration", message: "Bitte gib eine Dauer an" },
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Bitte gib eine Dauer an")).toBeVisible();
		await expect(canvas.getByLabelText(/^Dauer/, { selector: "input" })).toHaveAttribute("aria-invalid", "true");
		await expect(canvas.getByLabelText("Endzeit")).not.toHaveAttribute("aria-invalid", "true");
	},
};
