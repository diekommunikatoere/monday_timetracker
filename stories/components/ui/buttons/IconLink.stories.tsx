import { IconLink } from "@/components/ui/buttons/IconLink";
import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof IconLink> = {
	title: "UI/Buttons/IconLink",
	component: IconLink,
	tags: ["autodocs"],
	args: {
		href: "https://monday.com",
		size: "md",
	},
	render: (args) => (
		<IconLink aria-label="In monday.com öffnen" {...args}>
			<Icon name="open_in_new" size={18} />
		</IconLink>
	),
};

export default meta;
type Story = StoryObj<typeof IconLink>;

export const Default: Story = {};

export const Sizes: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<IconLink href="#board" size="sm" aria-label="Board öffnen (klein)">
				<Icon name="open_in_new" size={16} />
			</IconLink>
			<IconLink href="#board" size="md" aria-label="Board öffnen (mittel)">
				<Icon name="open_in_new" size={18} />
			</IconLink>
			<IconLink href="#board" size="lg" aria-label="Board öffnen (groß)">
				<Icon name="open_in_new" size={22} />
			</IconLink>
		</div>
	),
};
