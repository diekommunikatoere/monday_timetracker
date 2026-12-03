import { IconButton } from "@/components/ui/buttons/IconButton";
import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof IconButton> = {
	title: "UI/Buttons/IconButton",
	component: IconButton,
	tags: ["autodocs"],
	args: {
		variant: "primary",
		size: "md",
		disabled: false,
	},
	argTypes: {
		variant: {
			control: "select",
			options: ["primary", "outline", "secondary", "muted", "ghost", "destructive"],
		},
		size: {
			control: "select",
			options: ["xs", "sm", "md", "lg", "xl"],
		},
	},
	render: (args) => (
		<IconButton aria-label="Timer starten" {...args}>
			<Icon name="play_arrow" size={18} filled />
		</IconButton>
	),
};

export default meta;
type Story = StoryObj<typeof IconButton>;

export const Playground: Story = {};

export const Variants: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<IconButton variant="primary" aria-label="Starten">
				<Icon name="play_arrow" size={18} filled />
			</IconButton>
			<IconButton variant="outline" aria-label="Schließen">
				<Icon name="close" size={18} />
			</IconButton>
			<IconButton variant="secondary" aria-label="Pausieren">
				<Icon name="pause" size={18} />
			</IconButton>
			<IconButton variant="secondary" aria-label="Farbschema wechseln">
				<Icon name="light_mode" size={18} />
			</IconButton>
			<IconButton variant="ghost" aria-label="Farbschema wechseln">
				<Icon name="light_mode" size={18} />
			</IconButton>
			<IconButton variant="destructive" aria-label="Aktionen">
				<Icon name="more_vert" size={18} />
			</IconButton>
		</div>
	),
};

export const Disabled: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<IconButton variant="primary" disabled aria-label="Starten">
				<Icon name="play_arrow" size={18} filled />
			</IconButton>
			<IconButton variant="outline" disabled aria-label="Schließen">
				<Icon name="close" size={18} />
			</IconButton>
			<IconButton variant="secondary" disabled aria-label="Pausieren">
				<Icon name="pause" size={18} />
			</IconButton>
			<IconButton variant="secondary" disabled aria-label="Farbschema wechseln">
				<Icon name="light_mode" size={18} />
			</IconButton>
			<IconButton variant="ghost" disabled aria-label="Farbschema wechseln">
				<Icon name="light_mode" size={18} />
			</IconButton>
			<IconButton variant="destructive" disabled aria-label="Aktionen">
				<Icon name="more_vert" size={18} />
			</IconButton>
		</div>
	),
};

export const SizesAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
			<IconButton variant="primary" size="xs" aria-label="Sehr klein">
				<Icon name="edit" size={14} />
			</IconButton>
			<IconButton variant="primary" size="sm" aria-label="Klein">
				<Icon name="edit" size={16} />
			</IconButton>
			<IconButton variant="primary" size="md" aria-label="Mittel">
				<Icon name="edit" size={18} />
			</IconButton>
			<IconButton variant="primary" size="lg" aria-label="Groß">
				<Icon name="edit" size={22} />
			</IconButton>
			<IconButton variant="primary" size="xl" aria-label="Sehr groß">
				<Icon name="edit" size={26} />
			</IconButton>
		</div>
	),
};
