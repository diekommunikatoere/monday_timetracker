import path from "node:path";
import { fileURLToPath } from "node:url";

import type { StorybookConfig } from "@storybook/nextjs-vite";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(dirname, "..");

const config: StorybookConfig = {
	stories: ["../stories/**/*.stories.@(ts|tsx)"],
	addons: ["@storybook/addon-docs", "@storybook/addon-a11y", "@storybook/addon-vitest"],
	framework: "@storybook/nextjs-vite",
	staticDirs: ["../public"],
	viteFinal: async (viteConfig) => {
		const existingAlias = viteConfig.resolve?.alias;
		const mondayMockPath = path.resolve(dirname, "mocks/monday-browser-sdk.ts");

		const aliasEntries = Array.isArray(existingAlias)
			? existingAlias
			: Object.entries(existingAlias ?? {}).map(([find, replacement]) => ({
					find,
					replacement,
				}));

		return {
			...viteConfig,
			// `lib/supabase/client.ts` calls `createClient` at import time, which throws without a URL.
			// Placeholders let components that import it (e.g. via the edit-presence store) render;
			// creating the client sends no request, and stories never open a realtime channel.
			define: {
				...viteConfig.define,
				"process.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321"),
				"process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY": JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ?? "storybook-placeholder-key"),
			},
			resolve: {
				...viteConfig.resolve,
				alias: [
					{
						find: /^@\/lib\/monday-browser-sdk$/,
						replacement: mondayMockPath,
					},
					{
						find: path.resolve(repoRoot, "lib/monday-browser-sdk"),
						replacement: mondayMockPath,
					},
					...aliasEntries,
					{
						find: "@api",
						replacement: path.resolve(repoRoot, "app/api"),
					},
					{
						find: "@",
						replacement: repoRoot,
					},
				],
			},
		};
	},
};

export default config;
