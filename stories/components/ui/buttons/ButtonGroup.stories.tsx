import { Button } from "@/components/ui/buttons/Button";
import { ButtonGroup } from "@/components/ui/buttons/ButtonGroup";
import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof ButtonGroup> = {
	title: "UI/Buttons/ButtonGroup",
	component: ButtonGroup,
	tags: ["autodocs"],
	argTypes: {
		orientation: {
			control: "inline-radio",
			options: ["horizontal", "vertical"],
		},
	},
};

export default meta;
type Story = StoryObj<typeof ButtonGroup>;

export const Horizontal: Story = {
	args: {
		orientation: "horizontal",
	},
	render: (args) => (
		<ButtonGroup {...args}>
			<Button variant="default" iconLeft={<Icon name="chevron_left" size={18} />}>
				Zurück
			</Button>
			<Button variant="default">Heute</Button>
			<Button variant="default" iconRight={<Icon name="chevron_right" size={18} />}>
				Weiter
			</Button>
		</ButtonGroup>
	),
};

export const TimerControlsExample: Story = {
	render: () => (
		<ButtonGroup>
			<Button variant="primary" iconLeft={<Icon name="play_arrow" size={18} filled />}>
				Starten
			</Button>
			<Button variant="secondary" iconLeft={<Icon name="pause" size={18} />}>
				Pausieren
			</Button>
			<Button variant="tertiary" iconLeft={<Icon name="save" size={18} />}>
				Parken
			</Button>
		</ButtonGroup>
	),
};

export const Vertical: Story = {
	args: {
		orientation: "vertical",
	},
	render: (args) => (
		<div style={{ maxWidth: "220px" }}>
			<ButtonGroup {...args}>
				<Button variant="default">Tag</Button>
				<Button variant="default">Woche</Button>
				<Button variant="default">Monat</Button>
			</ButtonGroup>
		</div>
	),
};
