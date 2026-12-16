"use client";

import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/schedule/styles.css";
import "@mantine/notifications/styles.css";
import "@/public/css/fonts.css";
import "./globals.scss";
import { ColorSchemeScript, MantineProvider } from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { EditPresenceProvider } from "@/components/providers/EditPresenceProvider";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { TimerProvider } from "@/components/timer/TimerProvider";
import { datesSettings } from "@/components/ui/theme/dates";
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
					<DatesProvider settings={datesSettings}>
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
					</DatesProvider>
				</MantineProvider>
			</body>
		</html>
	);
}
