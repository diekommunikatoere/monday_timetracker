"use client";

import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/schedule/styles.css";
import "@mantine/notifications/styles.css";
import "@/public/css/mondayThemeMapping.css";
import "@/public/css/fonts.css";
import "./globals.scss";
import { ColorSchemeScript, MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { TimerProvider } from "@/components/features/timer/TimerProvider";
import { EditPresenceProvider } from "@/components/shared/EditPresenceProvider";
import { StoreProvider } from "@/components/StoreProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { theme } from "@/components/ui/theme/theme";
import { themeTokens } from "@/components/ui/theme/tokens";
import { useUserStore } from "@/stores/userStore";

const queryClient = new QueryClient();

export default function RootLayout({ children }: { children: React.ReactNode }) {
	const appTheme = useUserStore((state) => state.appTheme);

	return (
		<html lang="de" suppressHydrationWarning>
			<head>
				<ColorSchemeScript />
			</head>
			<body>
				<MantineProvider theme={theme} cssVariablesResolver={themeTokens} forceColorScheme={appTheme}>
					<Notifications />
					<QueryClientProvider client={queryClient}>
						<StoreProvider>
							<TimerProvider>
								<EditPresenceProvider>
									<ToastProvider>{children}</ToastProvider>
								</EditPresenceProvider>
							</TimerProvider>
						</StoreProvider>
					</QueryClientProvider>
				</MantineProvider>
			</body>
		</html>
	);
}
