// .storybook/decorators/withUserStore.tsx
// Per-story decorator that resets and optionally seeds useUserStore state.

import { useEffect } from "react";

import { useUserStore } from "@/stores/userStore";

import type { AppTheme, MondayTheme } from "@/stores/userStore";
import type { Decorator } from "@storybook/nextjs-vite";

export interface UserStoreStoryParameters {
	appTheme?: AppTheme;
	theme?: MondayTheme;
	authenticated?: boolean;
	/** Seeds `supabaseUser` with this profile id, for components that check entry ownership. */
	supabaseUserId?: string;
}

export const withUserStore: Decorator = (Story, context) => {
	const globalTheme: AppTheme = context.globals.theme === "dark" ? "dark" : "light";
	const overrides = (context.parameters?.userStore ?? {}) as UserStoreStoryParameters;
	const resolvedAppTheme: AppTheme = overrides.appTheme ?? globalTheme;
	const resolvedMondayTheme: MondayTheme = overrides.theme ?? (resolvedAppTheme === "dark" ? "dark" : "light");

	useEffect(() => {
		useUserStore.setState({
			mondayUser: null,
			supabaseUser: overrides.supabaseUserId ? { id: overrides.supabaseUserId, email: "anna.schmidt@example.com", name: "Anna Schmidt" } : null,
			permissions: [],
			authenticated: overrides.authenticated ?? false,
			theme: resolvedMondayTheme,
			appTheme: resolvedAppTheme,
		});
	}, [overrides.authenticated, overrides.supabaseUserId, resolvedAppTheme, resolvedMondayTheme]);

	return <Story />;
};
