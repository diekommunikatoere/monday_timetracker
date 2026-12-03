// .storybook/decorators/withAppProviders.tsx
// Global Storybook decorator providing Mantine theme, tokens, notifications, and monday theme classes.

import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { useEffect } from "react";

import { theme } from "@/components/ui/theme/theme";
import { themeTokens } from "@/components/ui/theme/tokens";
import { useUserStore } from "@/stores/userStore";

import type { UserStoreStoryParameters } from "./withUserStore";
import type { AppTheme } from "@/stores/userStore";
import type { Decorator } from "@storybook/nextjs-vite";

function AppProvidersShell({ initialTheme, children }: { initialTheme: AppTheme; children: React.ReactNode }) {
	const appTheme = useUserStore((state) => state.appTheme);

	useEffect(() => {
		useUserStore.setState({
			theme: initialTheme === "dark" ? "dark" : "light",
			appTheme: initialTheme,
		});
	}, [initialTheme]);

	useEffect(() => {
		if (typeof document === "undefined") return;
		const root = document.documentElement;
		root.classList.remove("light-app-theme", "dark-app-theme", "black-app-theme");
		root.classList.add(appTheme === "dark" ? "dark-app-theme" : "light-app-theme");
		document.body.style.backgroundColor = appTheme === "dark" ? "#000000" : "#ffffff";
	}, [appTheme]);

	const mondayThemeClass = appTheme === "dark" ? "dark-app-theme" : "light-app-theme";

	return (
		<MantineProvider theme={theme} cssVariablesResolver={themeTokens} forceColorScheme={appTheme}>
			<Notifications />
			<div
				className={mondayThemeClass}
				style={{
					padding: "16px",
					color: "var(--color--text-primary)",
					backgroundColor: "var(--color--background-primary)",
					fontFamily: "var(--font--primary)",
				}}
			>
				{children}
			</div>
		</MantineProvider>
	);
}

export const withAppProviders: Decorator = (Story, context) => {
	const toolbarTheme: AppTheme = context.globals.theme === "dark" ? "dark" : "light";
	const overrides = (context.parameters?.userStore ?? {}) as UserStoreStoryParameters;
	const initialTheme: AppTheme = overrides.appTheme ?? toolbarTheme;

	return (
		<AppProvidersShell initialTheme={initialTheme}>
			<Story />
		</AppProvidersShell>
	);
};
