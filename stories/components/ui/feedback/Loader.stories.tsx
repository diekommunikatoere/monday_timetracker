import { Group, Loader } from "@mantine/core";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof Loader> = {
	component: Loader,
	tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof Loader>;

export const Default: Story = {};

/** The sizes used in the app: inline (14–16 px), `sm` in buttons and cells, `lg` for page loads. */
export const Sizes: Story = {
	render: () => (
		<Group align="center" gap="lg">
			<Loader size={14} />
			<Loader size={16} />
			<Loader size="sm" />
			<Loader />
			<Loader size="lg" />
		</Group>
	),
};
