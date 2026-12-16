import { Checkbox, Table } from "@mantine/core";
import { useState } from "react";
import { expect } from "storybook/test";

import styles from "@/components/styles/ui/tables/Table.module.css";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

type Row = { id: string; task: string; user: string; hours: string; draft?: boolean };

const ROWS: Row[] = [
	{ id: "1", task: "Konzeption Startseite", user: "Anna Weber", hours: "02:30" },
	{ id: "2", task: "Abstimmung Kunde", user: "Jonas Klein", hours: "01:00", draft: true },
	{ id: "3", task: "Umsetzung Navigation", user: "Anna Weber", hours: "04:15" },
	{ id: "4", task: "Code-Review", user: "Lea Fischer", hours: "00:45" },
];

const meta: Meta<typeof Table> = {
	component: Table,
	tags: ["autodocs"],
	args: {
		withTableBorder: true,
		withColumnBorders: true,
		withRowBorders: true,
		verticalSpacing: "sm",
	},
};

export default meta;
type Story = StoryObj<typeof Table>;

function ReadOnlyRows() {
	return (
		<Table.Tbody>
			{ROWS.map((row) => (
				<Table.Tr key={row.id}>
					<Table.Td>{row.task}</Table.Td>
					<Table.Td>{row.user}</Table.Td>
					<Table.Td ta="right">{row.hours}</Table.Td>
				</Table.Tr>
			))}
		</Table.Tbody>
	);
}

function Head({ withSelect }: { withSelect?: boolean }) {
	return (
		<Table.Thead>
			<Table.Tr>
				{withSelect ? <Table.Th w={40} /> : null}
				<Table.Th>Aufgabe</Table.Th>
				<Table.Th>Mitarbeiter</Table.Th>
				<Table.Th ta="right">Dauer</Table.Th>
			</Table.Tr>
		</Table.Thead>
	);
}

/** Read-only table: theme look only, no row hover (no `highlightOnHover`). */
export const ReadOnly: Story = {
	render: (args) => (
		<Table {...args}>
			<Head />
			<ReadOnlyRows />
		</Table>
	),
	play: async ({ canvas }) => {
		const row = canvas.getByRole("cell", { name: "Code-Review" }).closest("tr");
		await expect(row).not.toHaveAttribute("data-hover");
	},
};

/** Striped read-only table, as in the Abrechnung detail tables. */
export const Striped: Story = {
	args: { striped: true },
	render: ReadOnly.render,
};

/** Totals row in `Table.Tfoot`, as in `AuswertungTable`. */
export const WithFooter: Story = {
	render: (args) => (
		<Table {...args}>
			<Head />
			<ReadOnlyRows />
			<Table.Tfoot>
				<Table.Tr>
					<Table.Th>Gesamt</Table.Th>
					<Table.Th />
					<Table.Th ta="right">08:30</Table.Th>
				</Table.Tr>
			</Table.Tfoot>
		</Table>
	),
};

function SelectableTable(args: Story["args"]) {
	const [selected, setSelected] = useState<string[]>(["3"]);
	const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

	return (
		<Table {...args} highlightOnHover>
			<Head withSelect />
			<Table.Tbody>
				{ROWS.map((row) => (
					<Table.Tr key={row.id} className={selected.includes(row.id) ? styles.selected : row.draft ? styles.highlighted : undefined}>
						<Table.Td>
							<Checkbox aria-label={`${row.task} auswählen`} checked={selected.includes(row.id)} onChange={() => toggle(row.id)} />
						</Table.Td>
						<Table.Td>{row.task}</Table.Td>
						<Table.Td>{row.user}</Table.Td>
						<Table.Td ta="right">{row.hours}</Table.Td>
					</Table.Tr>
				))}
			</Table.Tbody>
		</Table>
	);
}

/**
 * Interactive table with selectable rows, as in `TimeEntryTable`: `highlightOnHover`
 * enables row hover, and rows carry the `selected` / `highlighted` (draft) states.
 */
export const SelectableRows: Story = {
	render: (args) => <SelectableTable {...args} />,
	play: async ({ canvas, userEvent }) => {
		const checkbox = canvas.getByRole("checkbox", { name: "Code-Review auswählen" });
		await expect(checkbox.closest("tr")).toHaveAttribute("data-hover");
		await userEvent.click(checkbox);
		await expect(checkbox).toBeChecked();
		await expect(checkbox.closest("tr")).toHaveClass(styles.selected);
	},
};
