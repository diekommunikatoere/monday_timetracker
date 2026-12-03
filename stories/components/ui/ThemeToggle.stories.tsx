import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useUserStore } from "@/stores/userStore";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function ThemeToggleDemo() {
	const appTheme = useUserStore((state) => state.appTheme);

	return (
		<div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "12px" }}>
			<ThemeToggle />
			<span style={{ fontSize: "var(--font--size-sm)" }}>
				Aktuelles Farbschema: <strong>{appTheme === "light" ? "Hell (Light)" : "Dunkel (Dark)"}</strong>
			</span>
		</div>
	);
}

const meta: Meta<typeof ThemeToggle> = {
	title: "UI/Theme/ThemeToggle",
	component: ThemeToggle,
	tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof ThemeToggle>;

export const LightModeDefault: Story = {
	render: () => <ThemeToggleDemo />,
	parameters: {
		userStore: {
			appTheme: "light",
		},
	},
};

export const DarkModeActive: Story = {
	render: () => <ThemeToggleDemo />,
	parameters: {
		userStore: {
			appTheme: "dark",
		},
	},
};
