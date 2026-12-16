import { Button, Card, Flex, Group, Text } from "@mantine/core";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

// The theme gives every Card the `--theme--card` background (Card.module.css).

const meta: Meta<typeof Card> = {
	component: Card,
	tags: ["autodocs"],
	args: {
		withBorder: true,
		padding: "lg",
	},
};

export default meta;
type Story = StoryObj<typeof Card>;

/** A settings section, as used in the admin tabs. */
export const Default: Story = {
	render: (args) => (
		<Card {...args} maw={420}>
			<Text fw={600} mb={4}>
				Sentinel
			</Text>
			<Text size="sm" c="dimmed">
				Sammelt Spalten-Synchronisierungen aus monday-Webhooks und führt sie gebündelt aus.
			</Text>
		</Card>
	),
};

/** Role summary tiles in a row, as in the Abrechnung breakdown. */
export const SummaryTiles: Story = {
	render: (args) => (
		<Flex gap="sm" wrap="wrap" maw={640}>
			{[
				["Design", "12:30"],
				["Entwicklung", "24:15"],
				["Projektmanagement", "06:00"],
			].map(([role, hours]) => (
				<Card key={role} {...args} padding="sm" radius="sm" style={{ flex: 1, minWidth: "150px", flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
					<Text size="sm">{role}</Text>
					<Text size="sm" fw={600}>
						{hours}
					</Text>
				</Card>
			))}
		</Flex>
	),
};

/** A floating action bar, as the bulk actions of the time-entry table. */
export const ActionBar: Story = {
	args: { padding: "md", radius: "md" },
	render: (args) => (
		<Card {...args} maw={480}>
			<Group justify="space-between">
				<Text size="sm">3 Einträge ausgewählt</Text>
				<Group gap="xs">
					<Button variant="outline">Abbrechen</Button>
					<Button variant="destructive">Löschen</Button>
				</Group>
			</Group>
		</Card>
	),
};
