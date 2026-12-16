import { ActionIcon, Group, Tooltip } from "@mantine/core";
import { expect } from "storybook/test";

import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

// Tooltips render inline (`withinPortal={false}`) so `play` can query them through `canvas`.

const meta: Meta<typeof Tooltip> = {
	component: Tooltip,
	tags: ["autodocs"],
	args: {
		label: "Timer zurücksetzen",
		position: "top",
		withArrow: true,
		withinPortal: false,
	},
};

export default meta;
type Story = StoryObj<typeof Tooltip>;

/** The app's standard tooltip on an icon button: top, with arrow. */
export const Default: Story = {
	render: (args) => (
		<Tooltip {...args}>
			<ActionIcon variant="secondary" size="lg" aria-label="Timer zurücksetzen">
				<Icon name="restart_alt" size={24} />
			</ActionIcon>
		</Tooltip>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.hover(canvas.getByRole("button", { name: "Timer zurücksetzen" }));
		await expect(await canvas.findByRole("tooltip")).toHaveTextContent("Timer zurücksetzen");
	},
};

/** Positions used in the app. */
export const Positions: Story = {
	render: (args) => (
		<Group gap="xl" p="xl">
			{(["top", "bottom", "left"] as const).map((position) => (
				<Tooltip key={position} {...args} label={`Position: ${position}`} position={position} opened>
					<ActionIcon variant="secondary" aria-label={position}>
						<Icon name="info" size={18} />
					</ActionIcon>
				</Tooltip>
			))}
		</Group>
	),
};
