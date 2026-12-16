import { MultiSelect } from "@mantine/core";
import { useState } from "react";
import { expect, screen } from "storybook/test";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const STATUS_OPTIONS = [
	{ value: "Offen", label: "Offen" },
	{ value: "In Arbeit", label: "In Arbeit" },
	{ value: "Abgerechnet", label: "Abgerechnet" },
	{ value: "Pausiert", label: "Pausiert" },
];

function InteractiveMultiSelectDemo() {
	const [value, setValue] = useState<string[]>(["Offen"]);

	return (
		<div style={{ maxWidth: "340px" }}>
			<MultiSelect label="Budget-Status" placeholder={value.length === 0 ? "Status auswählen" : undefined} data={STATUS_OPTIONS} value={value} onChange={setValue} searchable clearable clearButtonProps={{ "aria-label": "Auswahl löschen" }} />
		</div>
	);
}

const meta: Meta<typeof MultiSelect> = {
	component: MultiSelect,
	tags: ["autodocs"],
	args: {
		label: "Budget-Status",
		placeholder: "Status auswählen",
		data: STATUS_OPTIONS,
		searchable: true,
		clearable: true,
		clearButtonProps: { "aria-label": "Auswahl löschen" },
	},
};

export default meta;
type Story = StoryObj<typeof MultiSelect>;

/**
 * Themed like `Select`: the same option and dropdown classes from `Select.module.css`.
 * Use `searchable` when the placeholder goes away with a value: a non-searchable MultiSelect
 * with values and no placeholder hides its input, and with it the input's label.
 */
export const Interactive: Story = {
	render: () => <InteractiveMultiSelectDemo />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox", { name: "Budget-Status" }));
		// The dropdown renders in a portal, outside the story canvas.
		await userEvent.click(await screen.findByRole("option", { name: "Abgerechnet" }));
		await expect(canvas.getByText("Offen")).toBeVisible();
		await expect(canvas.getByText("Abgerechnet")).toBeVisible();
	},
};

export const ErrorAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "340px" }}>
			<MultiSelect label="Standard" placeholder="Status auswählen" data={STATUS_OPTIONS} />
			<MultiSelect label="Fehler" placeholder="Status auswählen" data={STATUS_OPTIONS} error="Bitte wähle mindestens einen Status aus." />
			<MultiSelect label="Deaktiviert" data={STATUS_OPTIONS} value={["Offen", "Pausiert"]} searchable disabled />
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("combobox", { name: "Deaktiviert" })).toBeDisabled();
	},
};
