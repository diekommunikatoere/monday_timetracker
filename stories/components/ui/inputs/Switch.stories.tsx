import { Stack, Switch } from "@mantine/core";
import { useState } from "react";
import { expect, fn } from "storybook/test";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

// The theme sets `withThumbIndicator: false` for every Switch.

const meta: Meta<typeof Switch> = {
	component: Switch,
	tags: ["autodocs"],
	args: {
		label: "Als Entwurf speichern",
		onChange: fn(),
	},
};

export default meta;
type Story = StoryObj<typeof Switch>;

function ControlledSwitch(args: Story["args"]) {
	const [checked, setChecked] = useState(false);

	return (
		<Switch
			{...args}
			checked={checked}
			onChange={(event) => {
				setChecked(event.currentTarget.checked);
				args?.onChange?.(event);
			}}
		/>
	);
}

export const Default: Story = {
	render: (args) => <ControlledSwitch {...args} />,
	play: async ({ args, canvas, userEvent }) => {
		const toggle = canvas.getByRole("switch", { name: "Als Entwurf speichern" });
		await expect(toggle).not.toBeChecked();
		await userEvent.click(toggle);
		await expect(toggle).toBeChecked();
		await expect(args.onChange).toHaveBeenCalledTimes(1);
	},
};

/** With a description, as the Sentinel valve switch in the admin area. */
export const WithDescription: Story = {
	args: {
		label: "Ventil geöffnet",
		description: "Geschlossen: Synchronisierungen werden gesammelt, aber nicht ausgeführt.",
		defaultChecked: true,
	},
};

/** The sizes used in filter bars and forms. */
export const Sizes: Story = {
	render: () => (
		<Stack gap="sm">
			<Switch size="xs" label="Inaktive Benutzer einbeziehen (xs)" />
			<Switch size="sm" label="Inaktive Benutzer einbeziehen (sm)" />
			<Switch label="Inaktive Benutzer einbeziehen (md)" />
		</Stack>
	),
};

export const Disabled: Story = {
	args: {
		label: "Sync aktivieren",
		disabled: true,
		defaultChecked: true,
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("switch", { name: "Sync aktivieren" })).toBeDisabled();
	},
};
