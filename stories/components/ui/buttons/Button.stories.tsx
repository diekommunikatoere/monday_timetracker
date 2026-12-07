import { Button } from "@/components/ui/buttons/Button";
import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof Button> = {
	title: "UI/Buttons/Button",
	component: Button,
	tags: ["autodocs"],
	args: {
		children: "Zeiteintrag speichern",
		variant: "primary",
		disabled: false,
		loading: false,
	},
	argTypes: {
		variant: {
			control: "select",
			options: ["primary", "secondary", "outline", "muted", "destructive", "ghost"],
		},
	},
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {};

export const AllVariants: Story = {
	render: () => (
		<div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
			<Button variant="primary">Primary</Button>
			<Button variant="secondary">Secondary</Button>
			<Button variant="outline">Outline</Button>
			<Button variant="destructive">Destructive</Button>
			<Button variant="ghost">Ghost</Button>
		</div>
	),
};

export const WithIcons: Story = {
	render: () => (
		<div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
			<Button variant="primary" iconLeft={<Icon name="add" size={18} />}>
				Manueller Eintrag
			</Button>
			<Button variant="secondary" iconRight={<Icon name="chevron_right" size={18} />}>
				Weiter
			</Button>
			<Button variant="destructive" iconLeft={<Icon name="delete" size={18} />}>
				Auswahl löschen
			</Button>
		</div>
	),
};

export const LoadingAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
			<Button variant="primary" loading>
				Saving...
			</Button>
			<Button variant="primary" disabled>
				Primary
			</Button>
			<Button variant="secondary" disabled>
				Secondary
			</Button>
			<Button variant="outline" disabled>
				Outline
			</Button>
			<Button variant="destructive" disabled>
				Destructive
			</Button>
			<Button variant="ghost" disabled>
				Ghost
			</Button>
		</div>
	),
};
