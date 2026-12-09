import { TimeInput } from "@mantine/dates";
import { useState } from "react";

import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function ControlledTimeInputDemo() {
	const [start, setStart] = useState("09:00");
	const [end, setEnd] = useState("11:30");

	return (
		<div style={{ display: "flex", gap: "16px", maxWidth: "380px" }}>
			<TimeInput label="Startzeit" value={start} onChange={(event) => setStart(event.currentTarget.value)} leftSection={<Icon name="schedule" size={18} />} style={{ flex: 1 }} />
			<TimeInput label="Endzeit" value={end} onChange={(event) => setEnd(event.currentTarget.value)} leftSection={<Icon name="schedule" size={18} />} style={{ flex: 1 }} />
		</div>
	);
}

const meta: Meta<typeof TimeInput> = {
	title: "UI/Forms/TimeInput",
	component: TimeInput,
	tags: ["autodocs"],
	args: {
		label: "Dauer",
		defaultValue: "01:30",
		disabled: false,
	},
};

export default meta;
type Story = StoryObj<typeof TimeInput>;

export const Default: Story = {
	render: (args) => (
		<div style={{ maxWidth: "200px" }}>
			<TimeInput {...args} />
		</div>
	),
};

export const StartAndEndPair: Story = {
	render: () => <ControlledTimeInputDemo />,
};

export const ErrorAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "240px" }}>
			<TimeInput label="Fehler" defaultValue="18:00" error="Endzeit muss nach der Startzeit liegen." />
			<TimeInput label="Deaktiviert" defaultValue="02:15" disabled />
		</div>
	),
};
