import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: [
			{ find: "@api", replacement: path.resolve(__dirname, "app/api") },
			{ find: "@", replacement: path.resolve(__dirname, ".") },
		],
	},
	test: {
		environment: "node",
		include: ["**/*.test.ts"],
		exclude: ["**/node_modules/**", ".next/**", "storybook-static/**", "stories/**"],
		env: {
			TZ: "Europe/Berlin",
		},
	},
});
