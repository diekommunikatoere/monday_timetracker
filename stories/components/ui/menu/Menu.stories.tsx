import { ActionIcon, Menu } from "@mantine/core";
import { useState } from "react";
import { expect, fn, waitFor } from "storybook/test";

import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

// Dropdowns render inline (`withinPortal={false}`) so `play` can query them through `canvas`.

const meta: Meta<typeof Menu> = {
	component: Menu,
	tags: ["autodocs"],
	args: {
		onOpen: fn(),
	},
};

export default meta;
type Story = StoryObj<typeof Menu>;

/** Row actions as in `TimeEntryRowMenu`: arrow, divider and a destructive "Löschen" item. */
export const RowActions: Story = {
	render: (args) => (
		<Menu {...args} width={180} position="bottom-end" offset={4} withArrow withinPortal={false}>
			<Menu.Target>
				<ActionIcon variant="secondary" size="sm" aria-label="Aktionen">
					<Icon name="more_vert" size={18} />
				</ActionIcon>
			</Menu.Target>
			<Menu.Dropdown>
				<Menu.Item leftSection={<Icon name="save" size={18} />}>Zuweisen</Menu.Item>
				<Menu.Divider />
				<Menu.Item leftSection={<Icon name="edit" size={18} />}>Bearbeiten</Menu.Item>
				<Menu.Item mod="destructive" leftSection={<Icon name="delete" size={18} />}>
					Löschen
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	),
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Aktionen" }));
		await expect(args.onOpen).toHaveBeenCalled();
		const deleteItem = await canvas.findByRole("menuitem", { name: "Löschen" });
		await expect(deleteItem).toHaveAttribute("data-destructive");
		await expect(canvas.getByRole("menuitem", { name: "Bearbeiten" })).not.toHaveAttribute("data-destructive");
	},
};

/** A disabled item, as `EditLockMenuItem` shows while another user edits the entry. */
export const DisabledItem: Story = {
	render: (args) => (
		<Menu {...args} width={200} withinPortal={false} defaultOpened>
			<Menu.Target>
				<ActionIcon variant="secondary" size="sm" aria-label="Aktionen">
					<Icon name="more_vert" size={18} />
				</ActionIcon>
			</Menu.Target>
			<Menu.Dropdown>
				<Menu.Item leftSection={<Icon name="lock" size={18} />} disabled>
					In Bearbeitung
				</Menu.Item>
				<Menu.Item mod="destructive" leftSection={<Icon name="delete" size={18} />}>
					Löschen
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	),
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("menuitem", { name: "In Bearbeitung" })).toBeDisabled();
	},
};

function ThemeSubmenu(args: Story["args"]) {
	const [theme, setTheme] = useState<string | null>("light");

	return (
		<Menu {...args} width={200} position="bottom-start" withinPortal={false} closeOnItemClick={false}>
			<Menu.Target>
				<ActionIcon size="lg" variant="ghost" aria-label="Menü">
					<Icon name="menu" size={24} />
				</ActionIcon>
			</Menu.Target>
			<Menu.Dropdown>
				<Menu.Item leftSection={<Icon name="home" size={16} />}>Zeiterfassung</Menu.Item>
				<Menu.Item leftSection={<Icon name="bar_chart" size={16} />}>Auswertung</Menu.Item>
				<Menu.Divider />
				<Menu.Sub>
					<Menu.Sub.Target>
						<Menu.Sub.Item>Darstellung</Menu.Sub.Item>
					</Menu.Sub.Target>
					<Menu.Sub.Dropdown>
						<Menu.RadioGroup value={theme} onChange={setTheme}>
							<Menu.RadioItem value="light" checkIcon={<Icon name="check" size={16} color="var(--theme--primary)" />}>
								Hell
							</Menu.RadioItem>
							<Menu.RadioItem value="dark" checkIcon={<Icon name="check" size={16} color="var(--theme--primary)" />}>
								Dunkel
							</Menu.RadioItem>
						</Menu.RadioGroup>
					</Menu.Sub.Dropdown>
				</Menu.Sub>
			</Menu.Dropdown>
		</Menu>
	);
}

/** Navigation menu with a radio submenu, as in `DashboardMenuButton`. */
export const WithSubmenu: Story = {
	render: (args) => <ThemeSubmenu {...args} />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Menü" }));
		// Drive the submenu by keyboard: the synthetic pointer events of `userEvent` carry no
		// coordinates, so moving from "Darstellung" into the submenu leaves its hover safe area
		// and closes it before the click lands.
		const submenuItem = await canvas.findByRole("menuitem", { name: "Darstellung" });
		submenuItem.focus();
		await userEvent.keyboard("{ArrowRight}");
		const hell = await canvas.findByRole("menuitemradio", { name: "Hell" });
		await waitFor(() => expect(hell).toHaveFocus());
		await userEvent.keyboard("{ArrowDown}");
		await waitFor(() => expect(canvas.getByRole("menuitemradio", { name: "Dunkel" })).toHaveFocus());
		await userEvent.keyboard("{Enter}");
		await expect(canvas.getByRole("menuitemradio", { name: "Dunkel" })).toHaveAttribute("aria-checked", "true");
		await expect(canvas.getByRole("menuitemradio", { name: "Hell" })).toHaveAttribute("aria-checked", "false");
	},
};
