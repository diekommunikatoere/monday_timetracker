import path from "node:path";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: [
			{ find: "@api", replacement: path.resolve(__dirname, "app/api") },
			{ find: "@", replacement: path.resolve(__dirname, ".") },
		],
	},
	test: {
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					environment: "node",
					include: ["**/*.test.ts"],
					exclude: ["**/node_modules/**", ".next/**", "storybook-static/**", "stories/**"],
					env: {
						TZ: "Europe/Berlin",
					},
				},
			},
			{
				extends: true,
				// Runs every story in the Storybook config as a test (render + play function + a11y),
				// in headless Chromium. See https://storybook.js.org/docs/writing-tests/integrations/vitest-addon
				plugins: [storybookTest({ configDir: path.resolve(__dirname, ".storybook") })],
				test: {
					name: "storybook",
					browser: {
						enabled: true,
						headless: true,
						provider: playwright({}),
						instances: [{ browser: "chromium" }],
					},
				},
			},
		],
	},
});
