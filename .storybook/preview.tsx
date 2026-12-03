// .storybook/preview.tsx
// Global Storybook styles, decorators, toolbar theme switcher, and Monday iframe viewports.

import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/notifications/styles.css";
import "@/public/css/mondayThemeMapping.css";
import "@/public/css/fonts.css";
import "material-symbols";
import "@/app/globals.scss";
import { MINIMAL_VIEWPORTS } from "storybook/viewport";

import { withAppProviders } from "./decorators/withAppProviders";
import { withUserStore } from "./decorators/withUserStore";

import type { Preview } from "@storybook/nextjs-vite";

const mondayViewports = {
	mondaySidebar: {
		name: "Monday Item Sidebar (420x800)",
		styles: {
			width: "420px",
			height: "800px",
		},
	},
	mondayDashboard: {
		name: "Monday Dashboard Widget (1280x800)",
		styles: {
			width: "1280px",
			height: "800px",
		},
	},
};

const preview: Preview = {
	decorators: [withUserStore, withAppProviders],
	initialGlobals: {
		theme: "light",
	},
	globalTypes: {
		theme: {
			description: "App color scheme (Mantine + monday theme tokens)",
			toolbar: {
				title: "Theme",
				icon: "mirror",
				items: [
					{ value: "light", title: "Light", icon: "sun" },
					{ value: "dark", title: "Dark", icon: "moon" },
				],
				dynamicTitle: true,
			},
		},
	},
	parameters: {
		nextjs: {
			appDirectory: true,
		},
		backgrounds: {
			disable: true,
		},
		controls: {
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i,
			},
		},
		viewport: {
			options: {
				...mondayViewports,
				...MINIMAL_VIEWPORTS,
			},
		},
	},
};

export default preview;
