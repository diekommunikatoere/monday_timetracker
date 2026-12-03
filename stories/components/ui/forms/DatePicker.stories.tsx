import { useState } from "react";

import { DatePicker } from "@/components/ui/forms/DatePicker";
import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function SingleDateDemo() {
	const [value, setValue] = useState<string | null>("2026-11-25");

	return (
		<div style={{ maxWidth: "320px" }}>
			<DatePicker
				label="Datum"
				placeholder="Datum auswählen"
				value={value}
				onChange={setValue}
				valueFormat="DD.MM.YYYY"
				leftSection={<Icon name="calendar_today" size={18} color="var(--theme--muted-foreground)" />}
				leftSectionPointerEvents="none"
				clearable
				clearButtonProps={{ "aria-label": "Datum löschen" }}
				highlightToday
			/>
		</div>
	);
}

function RangeDateDemo() {
	const [range, setRange] = useState<[string | null, string | null]>(["2026-11-01", "2026-11-30"]);

	return (
		<div style={{ maxWidth: "360px" }}>
			<DatePicker type="range" label="Zeitraum" placeholder="Zeitraum auswählen" value={range} onChange={setRange} valueFormat="DD.MM.YYYY" allowSingleDateInRange clearable clearButtonProps={{ "aria-label": "Zeitraum löschen" }} />
		</div>
	);
}

const meta: Meta<typeof DatePicker> = {
	title: "UI/Forms/DatePicker",
	component: DatePicker,
	tags: ["autodocs"],
	args: {
		label: "Datum",
		placeholder: "Datum auswählen",
		valueFormat: "DD.MM.YYYY",
	},
};

export default meta;
type Story = StoryObj<typeof DatePicker>;

export const SingleDate: Story = {
	render: () => <SingleDateDemo />,
};

export const DateRange: Story = {
	render: () => <RangeDateDemo />,
};

export const ValidationAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "320px" }}>
			<DatePicker label="Fehler mit Standardtext (error={true})" placeholder="Datum auswählen" validationState="error" error />
			<DatePicker label="Fehler mit eigenem Text" placeholder="Datum auswählen" validationState="error" error="Das Datum liegt in der Zukunft." />
			<DatePicker label="Deaktiviert" value="2026-11-25" valueFormat="DD.MM.YYYY" disabled />
		</div>
	),
};
