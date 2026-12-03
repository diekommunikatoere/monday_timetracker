import { useState } from "react";

import { Select } from "@/components/ui/forms/Select";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const ROLE_OPTIONS = [
	{ value: "dev", label: "Entwicklung" },
	{ value: "design", label: "Screendesign" },
	{ value: "pm", label: "Projektmanagement" },
	{ value: "qa", label: "Qualitätssicherung" },
];

function InteractiveSelectDemo() {
	const [value, setValue] = useState<string | null>("dev");

	return (
		<div style={{ maxWidth: "340px" }}>
			<Select label="Rolle" placeholder="Rolle auswählen" data={ROLE_OPTIONS} value={value} onChange={setValue} searchable clearable clearButtonProps={{ "aria-label": "Rollenauswahl löschen" }} />
		</div>
	);
}

const meta: Meta<typeof Select> = {
	title: "UI/Forms/Select",
	component: Select,
	tags: ["autodocs"],
	args: {
		label: "Rolle",
		placeholder: "Rolle auswählen",
		data: ROLE_OPTIONS,
		clearable: true,
		searchable: true,
		clearButtonProps: { "aria-label": "Auswahl löschen" },
	},
	argTypes: {
		validationState: {
			control: "select",
			options: [undefined, "error", "warning", "success"],
		},
	},
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Interactive: Story = {
	render: () => <InteractiveSelectDemo />,
};

export const ValidationAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "340px" }}>
			<Select label="Standard" placeholder="Rolle auswählen" data={ROLE_OPTIONS} />
			<Select label="Fehler mit Standardtext (error={true})" placeholder="Rolle auswählen" data={ROLE_OPTIONS} validationState="error" error />
			<Select label="Fehler mit eigenem Text" placeholder="Rolle auswählen" data={ROLE_OPTIONS} validationState="error" error="Bitte wähle eine Rolle für die Abrechnung aus." />
			<Select label="Deaktiviert" data={ROLE_OPTIONS} value="pm" disabled />
		</div>
	),
};
