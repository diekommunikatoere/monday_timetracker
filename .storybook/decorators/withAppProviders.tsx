// .storybook/decorators/withAppProviders.tsx
// Global Storybook decorator providing Mantine theme, tokens, German dates settings and notifications.

import { MantineProvider } from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { Notifications } from "@mantine/notifications";
import { useEffect } from "react";

import { datesSettings } from "@/components/ui/theme/dates";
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
		document.body.style.backgroundColor = "var(--theme--background)";
	}, [appTheme]);

	return (
		<MantineProvider theme={theme} cssVariablesResolver={themeTokens} forceColorScheme={appTheme}>
			<DatesProvider settings={datesSettings}>
				<Notifications />
				<div
					style={{
						padding: "16px",
						color: "var(--theme--foreground)",
						backgroundColor: "var(--theme--background)",
						fontFamily: "var(--font--primary)",
					}}
				>
					{children}
				</div>
			</DatesProvider>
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
