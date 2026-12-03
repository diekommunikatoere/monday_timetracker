import { useState } from "react";

import { TreeSelect } from "@/components/ui/forms/TreeSelect";

import type { TreeNodeData } from "@mantine/core";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const SAMPLE_TREE_DATA: TreeNodeData[] = [
	{
		value: "group:sprint-12",
		label: "Sprint 12 - Relaunch",
		children: [
			{
				value: "job:design-system",
				label: "Design System & UI",
				children: [
					{ value: "item:101", label: "Button-Varianten abstimmen" },
					{ value: "item:102", label: "Storybook für Core-UI einrichten" },
				],
			},
			{
				value: "item:103",
				label: "Performance-Audit Startseite",
			},
		],
	},
	{
		value: "group:support",
		label: "Laufende Betreuung",
		children: [
			{ value: "item:201", label: "Redaktionsschulung vorbereiten" },
			{ value: "item:202", label: "Monatsreporting erstellen" },
		],
	},
];

function InteractiveTreeSelectDemo() {
	const [value, setValue] = useState<string | null>("item:102");

	return (
		<div style={{ maxWidth: "420px" }}>
			<TreeSelect label="Aufgabe" placeholder="Aufgabe auswählen" data={SAMPLE_TREE_DATA} value={value} onChange={setValue} defaultExpandedValues={["group:sprint-12", "job:design-system"]} expandOnClick searchable clearable clearButtonProps={{ "aria-label": "Aufgabenauswahl löschen" }} />
		</div>
	);
}

const meta: Meta<typeof TreeSelect> = {
	title: "UI/Forms/TreeSelect",
	component: TreeSelect,
	tags: ["autodocs"],
	args: {
		label: "Aufgabe",
		placeholder: "Aufgabe auswählen",
		data: SAMPLE_TREE_DATA,
		expandOnClick: true,
		clearable: true,
		clearButtonProps: { "aria-label": "Auswahl löschen" },
	},
};

export default meta;
type Story = StoryObj<typeof TreeSelect>;

export const Interactive: Story = {
	render: () => <InteractiveTreeSelectDemo />,
};

export const ValidationAndDisabled: Story = {
	render: () => (
		<div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "420px" }}>
			<TreeSelect label="Fehler mit Standardtext (error={true})" placeholder="Aufgabe auswählen" data={SAMPLE_TREE_DATA} validationState="error" error />
			<TreeSelect label="Fehler mit eigenem Text" placeholder="Aufgabe auswählen" data={SAMPLE_TREE_DATA} validationState="error" error="Bitte ordne den Zeiteintrag einer Aufgabe zu." />
			<TreeSelect label="Deaktiviert" data={SAMPLE_TREE_DATA} value="item:201" disabled />
		</div>
	),
};
