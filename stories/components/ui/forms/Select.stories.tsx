import { Select } from "@mantine/core";
import { useState } from "react";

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
			<Select<string> label="Rolle" placeholder="Rolle auswählen" data={ROLE_OPTIONS} value={value} onChange={setValue} searchable clearable clearButtonProps={{ "aria-label": "Rollenauswahl löschen" }} />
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
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Interactive: Story = {
	render: () => <InteractiveSelectDemo />,
};

export const ErrorAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "340px" }}>
			<Select label="Standard" placeholder="Rolle auswählen" data={ROLE_OPTIONS} />
			<Select label="Fehler" placeholder="Rolle auswählen" data={ROLE_OPTIONS} error="Bitte wähle eine Rolle für die Abrechnung aus." />
			<Select label="Deaktiviert" data={ROLE_OPTIONS} value="pm" disabled />
		</div>
	),
};
