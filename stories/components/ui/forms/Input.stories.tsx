import { useState } from "react";

import { Input, Textarea } from "@/components/ui/forms/Input";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function ClearableInputDemo() {
	const [value, setValue] = useState("Konzeption Landingpage");

	return (
		<div style={{ maxWidth: "360px" }}>
			<Input label="Kommentar" placeholder="Tätigkeit beschreiben..." value={value} onChange={(event) => setValue(event.currentTarget.value)} clearable onClear={() => setValue("")} />
		</div>
	);
}

const meta: Meta<typeof Input> = {
	title: "UI/Forms/Input",
	component: Input,
	tags: ["autodocs"],
	args: {
		label: "Kommentar",
		placeholder: "Tätigkeit beschreiben...",
		disabled: false,
	},
	argTypes: {
		validationState: {
			control: "select",
			options: [undefined, "error", "warning", "success"],
		},
	},
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
	render: (args) => (
		<div style={{ maxWidth: "360px" }}>
			<Input {...args} />
		</div>
	),
};

export const Clearable: Story = {
	render: () => <ClearableInputDemo />,
};

export const ValidationStates: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "360px" }}>
			<Input label="Standard" defaultValue="Abstimmung im Team" />
			<Input label="Erfolg (success)" validationState="success" defaultValue="Freigegeben" />
			<Input label="Warnung (warning)" validationState="warning" defaultValue="Ohne Aufgabenbezug" />
			<Input label="Fehler mit Standardtext (error={true})" validationState="error" error />
			<Input label="Fehler mit eigenem Text" validationState="error" error="Bitte gib einen Kommentar ein." />
			<Input label="Deaktiviert" defaultValue="Gesperrter Wert" disabled />
		</div>
	),
};

export const MultilineTextarea: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "420px" }}>
			<Textarea label="Beschreibung" placeholder="Details zum Zeiteintrag..." rows={3} defaultValue="Frontend-Komponenten in Storybook isoliert und Farbschemata geprüft." />
			<Textarea label="Pflichtfeld mit Fehler" placeholder="Kommentar eingeben..." rows={3} validationState="error" error />
		</div>
	),
};
