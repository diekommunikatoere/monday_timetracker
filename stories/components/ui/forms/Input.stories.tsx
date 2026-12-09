import { Textarea } from "@mantine/core";
import { useState } from "react";
import { expect } from "storybook/test";

import { Input } from "@/components/ui/forms/Input";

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
	play: async ({ canvas, userEvent }) => {
		const input = canvas.getByLabelText("Kommentar");
		await expect(input).toHaveValue("Konzeption Landingpage");

		await userEvent.click(canvas.getByRole("button", { name: "Eingabe löschen" }));

		await expect(input).toHaveValue("");
		await expect(canvas.queryByRole("button", { name: "Eingabe löschen" })).not.toBeInTheDocument();
	},
};

export const States: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "360px" }}>
			<Input label="Standard" defaultValue="Abstimmung im Team" />
			<Input label="Fehler" defaultValue="" error="Bitte gib einen Kommentar ein." />
			<Input label="Deaktiviert" defaultValue="Gesperrter Wert" disabled />
		</div>
	),
};

export const MultilineTextarea: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "420px" }}>
			<Textarea label="Beschreibung" placeholder="Details zum Zeiteintrag..." rows={3} defaultValue="Frontend-Komponenten in Storybook isoliert und Farbschemata geprüft." />
			<Textarea label="Pflichtfeld mit Fehler" placeholder="Kommentar eingeben..." rows={3} error="Bitte gib eine Beschreibung ein." />
			<Textarea label="Deaktiviert" rows={3} defaultValue="Gesperrter Wert" disabled />
		</div>
	),
};
