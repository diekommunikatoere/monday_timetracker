import { useState } from "react";

import { Icon } from "@/components/ui/icons/Icon";
import { SegmentedControl } from "@/components/ui/inputs/SegmentedControl";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function ControlledSegmentedControl({ disabled = false }: { disabled?: boolean }) {
	const [value, setValue] = useState("table");

	return (
		<SegmentedControl
			value={value}
			onChange={setValue}
			disabled={disabled}
			data={[
				{
					value: "table",
					label: (
						<span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
							<Icon name="table_rows" size={16} />
							Tabelle
						</span>
					),
				},
				{
					value: "calendar",
					label: (
						<span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
							<Icon name="calendar_month" size={16} />
							Kalender
						</span>
					),
				},
			]}
		/>
	);
}

const meta: Meta<typeof SegmentedControl> = {
	title: "UI/Inputs/SegmentedControl",
	component: SegmentedControl,
	tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof SegmentedControl>;

export const ViewSwitcher: Story = {
	render: () => <ControlledSegmentedControl />,
};

export const TextOptions: Story = {
	args: {
		defaultValue: "week",
		data: [
			{ label: "Tag", value: "day" },
			{ label: "Woche", value: "week" },
			{ label: "Monat", value: "month" },
		],
	},
};

export const Disabled: Story = {
	render: () => <ControlledSegmentedControl disabled />,
};
