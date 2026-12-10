import { Alert, Stack } from "@mantine/core";

import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

// Mantine's `red` and `yellow` palettes are bridged to the theme's error/warning ramps.

const meta: Meta<typeof Alert> = {
	component: Alert,
	tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof Alert>;

/** Warning without icon, as the Sentinel status notes in the admin area. */
export const Warning: Story = {
	args: {
		color: "yellow",
		children: "Sentinel ist per Umgebungsvariable deaktiviert — Synchronisierungen laufen sofort.",
	},
};

/** Edit-lock notices from the edit modal, with icons. */
export const EditLockNotices: Story = {
	render: () => (
		<Stack maw={480}>
			<Alert color="red" icon={<Icon name="lock" size={18} />}>
				Anna Weber hat die Bearbeitung übernommen. Deine nicht gespeicherten Änderungen wurden nicht gespeichert.
			</Alert>
			<Alert color="yellow" icon={<Icon name="wifi_off" size={18} />}>
				Verbindung unterbrochen. Andere sehen gerade nicht, dass du diesen Eintrag bearbeitest.
			</Alert>
		</Stack>
	),
};
