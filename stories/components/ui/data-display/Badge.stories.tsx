import { Badge, Group } from "@mantine/core";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof Badge> = {
	component: Badge,
	tags: ["autodocs"],
	args: {
		variant: "light",
		children: "Entwurf",
	},
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const Default: Story = {};

/** Small status badges, as in the admin board lists. */
export const StatusBadges: Story = {
	render: () => (
		<Group gap="xs">
			<Badge size="xs" variant="light">
				Aktiv
			</Badge>
			<Badge size="xs" color="yellow" variant="light">
				Sync unvollständig
			</Badge>
			<Badge size="xs" color="gray" variant="light">
				Board nicht auswählbar
			</Badge>
		</Group>
	),
};

/** Utilization badges from the Abrechnung table: green up to 80 %, then yellow, orange and red. */
export const Utilization: Story = {
	render: () => (
		<Group gap="xs">
			<Badge variant="dot" color="green" fw={600}>
				64 %
			</Badge>
			<Badge variant="dot" color="yellow" fw={600}>
				85 %
			</Badge>
			<Badge variant="dot" color="orange" fw={600}>
				95 %
			</Badge>
			<Badge variant="dot" color="red" fw={600}>
				112 %
			</Badge>
		</Group>
	),
};
