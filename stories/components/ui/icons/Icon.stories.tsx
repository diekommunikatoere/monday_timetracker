import { Icon } from "@/components/ui/icons/Icon";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const COMMON_ICONS = [
	"access_time",
	"add",
	"assignment_ind",
	"bar_chart",
	"calendar_month",
	"calendar_today",
	"check",
	"chevron_left",
	"chevron_right",
	"close",
	"collapse_all",
	"comment",
	"dark_mode",
	"date_range",
	"delete",
	"dock_to_right",
	"edit",
	"event_note",
	"expand_all",
	"expand_more",
	"filter_alt",
	"filter_alt_off",
	"home",
	"keyboard_return",
	"light_mode",
	"lock",
	"lock_open",
	"menu",
	"more_vert",
	"open_in_new",
	"pause",
	"play_arrow",
	"receipt_long",
	"refresh",
	"restart_alt",
	"save",
	"save_clock",
	"schedule",
	"search",
	"settings",
	"stop",
	"sync",
	"table",
	"table_rows",
	"today",
	"warning",
	"wifi_off",
] as const;

const meta: Meta<typeof Icon> = {
	title: "UI/Icons/Icon",
	component: Icon,
	tags: ["autodocs"],
	args: {
		name: "play_arrow",
		size: 24,
		weight: "default",
		filled: false,
		opsz: 24,
	},
	argTypes: {
		weight: {
			control: "inline-radio",
			options: ["default", "bold"],
		},
		color: {
			control: "color",
		},
	},
};

export default meta;
type Story = StoryObj<typeof Icon>;

export const Playground: Story = {};

export const Variants: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
			<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
				<Icon name="play_arrow" size={28} />
				<span style={{ fontSize: "12px" }}>Standard</span>
			</div>
			<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
				<Icon name="play_arrow" size={28} filled />
				<span style={{ fontSize: "12px" }}>Gefüllt</span>
			</div>
			<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
				<Icon name="play_arrow" size={28} weight="bold" />
				<span style={{ fontSize: "12px" }}>Fett (700)</span>
			</div>
			<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
				<Icon name="play_arrow" size={28} filled weight="bold" color="var(--color--primary-500)" />
				<span style={{ fontSize: "12px" }}>Primärfarbe</span>
			</div>
		</div>
	),
};

export const Sizes: Story = {
	render: () => (
		<div style={{ display: "flex", alignItems: "end", gap: "20px" }}>
			{[16, 18, 20, 24, 32, 40].map((size) => (
				<div key={size} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
					<Icon name="schedule" size={size} opsz={size} />
					<span style={{ fontSize: "12px", fontFamily: "var(--font--mono)" }}>{size}px</span>
				</div>
			))}
		</div>
	),
};

export const CommonAppIcons: Story = {
	render: () => (
		<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: "12px" }}>
			{COMMON_ICONS.map((iconName) => (
				<div
					key={iconName}
					style={{
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						gap: "8px",
						padding: "12px",
						borderRadius: "var(--border-radius--sm)",
						border: "1px solid var(--color--border-layout)",
					}}
				>
					<Icon name={iconName} size={24} />
					<code style={{ fontSize: "11px", fontFamily: "var(--font--mono)" }}>{iconName}</code>
				</div>
			))}
		</div>
	),
};
