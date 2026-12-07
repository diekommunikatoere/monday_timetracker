"use client";

import { Flex, Menu, Indicator } from "@mantine/core";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon, IconButton } from "@/components";
import { canAccessRoute } from "@/lib/permissions";
import { useUserStore } from "@/stores/userStore";

import styles from "@/components/styles/ui/menu/Menu.module.css";

/**
 * Hamburger menu of the dashboard header: links to the dashboard views plus a
 * "Darstellung" submenu that switches the app theme between light and dark.
 *
 * A view link is rendered only when `canAccessRoute` allows the current user
 * (`userStore.permissions` plus `supabaseUser.is_admin`) to open its path, and the
 * link of the current `pathname` is marked with an `Indicator`. The theme switch
 * calls `userStore.setTheme`, which persists to localStorage and the DB.
 *
 * @returns A Mantine `Menu` with an `IconButton` target.
 */
export function DashboardMenuButton() {
	const supabaseUser = useUserStore((state) => state.supabaseUser);
	const permissions = useUserStore((state) => state.permissions);
	const user = { permissions, isAdmin: supabaseUser?.is_admin };
	const appTheme = useUserStore((state) => state.appTheme);
	const setTheme = useUserStore((state) => state.setTheme);
	const pathname = usePathname();

	const renderViewLink = (label: string, path: string, icon: string) => {
		const isActive = pathname === path;

		if (!canAccessRoute(path, user)) {
			return null;
		}

		return (
			<Menu.Item p={0} classNames={{ item: styles.item }}>
				<Link href={path} style={{ display: "block", textDecoration: "none", color: "inherit", padding: "calc(var(--mantine-spacing-xs) / 1.5) var(--mantine-spacing-sm)" }}>
					<Indicator position="middle-end" size={8} disabled={!isActive}>
						<Flex align="center" gap={8}>
							<Icon name={icon} size={16} />
							{label}
						</Flex>
					</Indicator>
				</Link>
			</Menu.Item>
		);
	};

	return (
		<Menu shadow="md" width={200} position="bottom-start" transitionProps={{ transition: "pop-top-left", duration: 200 }}>
			<Menu.Target>
				<IconButton size="lg" variant="ghost">
					<Icon name="menu" size={24} />
				</IconButton>
			</Menu.Target>
			<Menu.Dropdown classNames={{ dropdown: styles.dropdown }}>
				{renderViewLink("Zeiterfassung", "/dashboards", "home")}
				{renderViewLink("Abrechnung", "/dashboards/analytics/abrechnung", "receipt_long")} {/* commented out until view is ready */}
				{renderViewLink("Auswertung", "/dashboards/analytics/auswertung", "bar_chart")}
				<Menu.Divider />
				<Menu.Sub>
					<Menu.Sub.Target>
						<Menu.Sub.Item classNames={{ item: styles.item }}>Darstellung</Menu.Sub.Item>
					</Menu.Sub.Target>

					<Menu.Sub.Dropdown classNames={{ dropdown: styles.dropdown }}>
						<Menu.RadioGroup value={appTheme} onChange={(value) => setTheme(value as "light" | "dark")}>
							<Menu.RadioItem value="light" checkIcon={<Icon name="check" size={16} color="var(--theme--primary)" />} classNames={{ item: styles.item }}>
								<Flex align="center" gap={8}>
									<Icon name="light_mode" size={16} />
									Hell
								</Flex>
							</Menu.RadioItem>
							<Menu.RadioItem value="dark" checkIcon={<Icon name="check" size={16} color="var(--theme--primary)" />} classNames={{ item: styles.item }}>
								<Flex align="center" gap={8}>
									<Icon name="dark_mode" size={16} />
									Dunkel
								</Flex>
							</Menu.RadioItem>
						</Menu.RadioGroup>
					</Menu.Sub.Dropdown>
				</Menu.Sub>
			</Menu.Dropdown>
		</Menu>
	);
}

export default DashboardMenuButton;
