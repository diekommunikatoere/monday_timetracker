import { ActionIcon } from "@mantine/core";

import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof ActionIcon> = {
	title: "UI/Buttons/ActionIcon",
	component: ActionIcon,
	tags: ["autodocs"],
	args: {
		variant: "primary",
		size: "md",
		disabled: false,
	},
	argTypes: {
		variant: {
			control: "select",
			options: ["primary", "secondary", "outline", "muted", "ghost", "destructive"],
		},
		size: {
			control: "select",
			options: ["xs", "sm", "md", "lg", "xl"],
		},
	},
	render: (args) => (
		<ActionIcon aria-label="Timer starten" {...args}>
			<Icon name="play_arrow" size={18} filled />
		</ActionIcon>
	),
};

export default meta;
type Story = StoryObj<typeof ActionIcon>;

export const Playground: Story = {};

export const Variants: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<ActionIcon variant="primary" aria-label="Starten">
				<Icon name="play_arrow" size={18} filled />
			</ActionIcon>
			<ActionIcon variant="secondary" aria-label="Pausieren">
				<Icon name="pause" size={18} />
			</ActionIcon>
			<ActionIcon variant="outline" aria-label="Schließen">
				<Icon name="close" size={18} />
			</ActionIcon>
			<ActionIcon variant="ghost" aria-label="Farbschema wechseln">
				<Icon name="light_mode" size={18} />
			</ActionIcon>
			<ActionIcon variant="destructive" aria-label="Aktionen">
				<Icon name="more_vert" size={18} />
			</ActionIcon>
		</div>
	),
};

export const Disabled: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<ActionIcon variant="primary" disabled aria-label="Starten">
				<Icon name="play_arrow" size={18} filled />
			</ActionIcon>
			<ActionIcon variant="secondary" disabled aria-label="Pausieren">
				<Icon name="pause" size={18} />
			</ActionIcon>
			<ActionIcon variant="outline" disabled aria-label="Schließen">
				<Icon name="close" size={18} />
			</ActionIcon>
			<ActionIcon variant="ghost" disabled aria-label="Farbschema wechseln">
				<Icon name="light_mode" size={18} />
			</ActionIcon>
			<ActionIcon variant="destructive" disabled aria-label="Aktionen">
				<Icon name="more_vert" size={18} />
			</ActionIcon>
		</div>
	),
};

export const SizesAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<ActionIcon variant="primary" size="xs" aria-label="Sehr klein">
				<Icon name="edit" size={14} />
			</ActionIcon>
			<ActionIcon variant="primary" size="sm" aria-label="Klein">
				<Icon name="edit" size={16} />
			</ActionIcon>
			<ActionIcon variant="primary" size="md" aria-label="Mittel">
				<Icon name="edit" size={18} />
			</ActionIcon>
			<ActionIcon variant="primary" size="lg" aria-label="Groß">
				<Icon name="edit" size={22} />
			</ActionIcon>
			<ActionIcon variant="primary" size="xl" aria-label="Sehr groß">
				<Icon name="edit" size={26} />
			</ActionIcon>
		</div>
	),
};
