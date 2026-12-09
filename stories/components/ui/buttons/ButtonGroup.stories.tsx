import { Button } from "@mantine/core";

import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof Button.Group> = {
	title: "UI/Buttons/ButtonGroup",
	component: Button.Group,
	tags: ["autodocs"],
	argTypes: {
		orientation: {
			control: "inline-radio",
			options: ["horizontal", "vertical"],
		},
		borderWidth: {
			control: "number",
		},
	},
};

export default meta;
type Story = StoryObj<typeof Button.Group>;

export const Horizontal: Story = {
	args: {
		orientation: "horizontal",
	},
	render: (args) => (
		<Button.Group {...args}>
			<Button variant="outline" leftSection={<Icon name="chevron_left" size={18} />}>
				Zurück
			</Button>
			<Button variant="outline">Heute</Button>
			<Button variant="outline" rightSection={<Icon name="chevron_right" size={18} />}>
				Weiter
			</Button>
		</Button.Group>
	),
};

export const TimerControlsExample: Story = {
	render: () => (
		<Button.Group>
			<Button variant="primary" leftSection={<Icon name="play_arrow" size={18} filled />}>
				Starten
			</Button>
			<Button variant="secondary" leftSection={<Icon name="pause" size={18} />}>
				Pausieren
			</Button>
			<Button variant="secondary" leftSection={<Icon name="save" size={18} />}>
				Parken
			</Button>
		</Button.Group>
	),
};

export const Vertical: Story = {
	args: {
		orientation: "vertical",
	},
	render: (args) => (
		<div style={{ maxWidth: "220px" }}>
			<Button.Group {...args}>
				<Button variant="outline">Tag</Button>
				<Button variant="outline">Woche</Button>
				<Button variant="outline">Monat</Button>
			</Button.Group>
		</div>
	),
};
