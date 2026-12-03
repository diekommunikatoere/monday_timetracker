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
			<Button variant="primary">Primär</Button>
			<Button variant="secondary">Sekundär</Button>
			<Button variant="outline">Tertiär</Button>
			<Button variant="secondary">Gedämpft</Button>
			<Button variant="destructive">Löschen</Button>
			<Button variant="ghost">Abbrechen</Button>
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
				Wird gespeichert...
			</Button>
			<Button variant="primary" disabled>
				Deaktiviert
			</Button>
			<Button variant="secondary" disabled>
				Deaktiviert
			</Button>
			<Button variant="outline" disabled>
				Deaktiviert
			</Button>
			<Button variant="secondary" disabled>
				Deaktiviert
			</Button>
			<Button variant="destructive" disabled>
				Deaktiviert
			</Button>
			<Button variant="ghost" disabled>
				Deaktiviert
			</Button>
		</div>
	),
};
