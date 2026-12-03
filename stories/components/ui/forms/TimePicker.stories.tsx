import { useState } from "react";

import { TimePicker } from "@/components/ui/forms/TimePicker";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function ControlledTimePickerDemo() {
	const [value, setValue] = useState("14:15");

	return (
		<div style={{ maxWidth: "240px" }}>
			<TimePicker label="Uhrzeit" value={value} onChange={setValue} withDropdown />
		</div>
	);
}

const meta: Meta<typeof TimePicker> = {
	title: "UI/Forms/TimePicker",
	component: TimePicker,
	tags: ["autodocs"],
	args: {
		label: "Uhrzeit",
		value: "09:30",
	},
	argTypes: {
		validationState: {
			control: "select",
			options: [undefined, "error", "warning", "success"],
		},
	},
};

export default meta;
type Story = StoryObj<typeof TimePicker>;

export const InteractiveWithDropdown: Story = {
	render: () => <ControlledTimePickerDemo />,
};

export const ValidationAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "240px" }}>
			<TimePicker label="Standard" value="08:45" />
			<TimePicker label="Fehler mit Standardtext (error={true})" value="" validationState="error" error />
			<TimePicker label="Fehler mit eigenem Text" value="23:59" validationState="error" error="Bitte gültige Arbeitszeit wählen." />
			<TimePicker label="Deaktiviert" value="12:00" disabled />
		</div>
	),
};
