import { palette, RAMP_STEPS } from "@/components/ui/theme/palette";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const RAMPS = Object.keys(palette) as Array<keyof typeof palette>;

/** Semantic roles: a surface token and the foreground token that is legible on it. */
const ROLE_PAIRS: Array<{ title: string; roles: Array<{ surface: string; foreground?: string }> }> = [
	{
		title: "Flächen",
		roles: [
			{ surface: "--theme--background", foreground: "--theme--foreground" },
			{ surface: "--theme--card", foreground: "--theme--card-foreground" },
			{ surface: "--theme--popover", foreground: "--theme--popover-foreground" },
			{ surface: "--theme--muted", foreground: "--theme--muted-foreground" },
			{ surface: "--theme--accent", foreground: "--theme--accent-foreground" },
			{ surface: "--theme--selected" },
		],
	},
	{
		title: "Aktionen & Status",
		roles: [
			{ surface: "--theme--primary", foreground: "--theme--primary-foreground" },
			{ surface: "--theme--secondary", foreground: "--theme--secondary-foreground" },
			{ surface: "--theme--destructive", foreground: "--theme--destructive-foreground" },
			{ surface: "--theme--success", foreground: "--theme--success-foreground" },
			{ surface: "--theme--warning", foreground: "--theme--warning-foreground" },
		],
	},
	{
		title: "Dezente Status-Flächen",
		roles: [
			{ surface: "--theme--primary-subtle", foreground: "--theme--primary-subtle-foreground" },
			{ surface: "--theme--destructive-subtle", foreground: "--theme--destructive-subtle-foreground" },
			{ surface: "--theme--success-subtle", foreground: "--theme--success-subtle-foreground" },
			{ surface: "--theme--warning-subtle", foreground: "--theme--warning-subtle-foreground" },
		],
	},
	{
		title: "Rahmen, Fokus & Overlay",
		roles: [{ surface: "--theme--border" }, { surface: "--theme--input" }, { surface: "--theme--ring" }, { surface: "--theme--overlay" }, { surface: "--theme--link" }, { surface: "--theme--destructive-text" }],
	},
];

const TYPE_SCALE = ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"] as const;
const SHADOWS = ["--box-shadow--2xs", "--box-shadow--xs", "--box-shadow--sm", "--box-shadow--md", "--box-shadow--lg", "--box-shadow--xl", "--box-shadow--2xl", "--inset-shadow--2xs", "--inset-shadow--xs", "--inset-shadow--sm"];

const swatchBorder = "1px solid var(--theme--border)";

function TokensShowcase() {
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
			<section>
				<h2 style={{ marginBottom: "16px" }}>Farbpaletten (--color--*, 50 hell - 950 dunkel)</h2>
				<div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
					{RAMPS.map((name) => (
						<div key={name}>
							<div style={{ fontWeight: 600, marginBottom: "8px", textTransform: "capitalize" }}>{name}</div>
							<div style={{ display: "grid", gridTemplateColumns: "repeat(11, minmax(64px, 1fr))", gap: "8px" }}>
								{RAMP_STEPS.map((step) => (
									<div key={step} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
										<div style={{ height: "44px", borderRadius: "var(--border-radius--sm)", backgroundColor: `var(--color--${name}-${step})`, border: swatchBorder }} />
										<span style={{ fontSize: "11px", fontFamily: "var(--font--mono)" }}>{step}</span>
										<span style={{ fontSize: "11px", color: "var(--theme--muted-foreground)", fontFamily: "var(--font--mono)" }}>{palette[name][step]}</span>
									</div>
								))}
							</div>
						</div>
					))}
				</div>
			</section>

			<section>
				<h2 style={{ marginBottom: "16px" }}>Semantische Rollen (--theme--*, aktuelles Theme)</h2>
				<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
					{ROLE_PAIRS.map((group) => (
						<div key={group.title} style={{ padding: "16px", borderRadius: "var(--border-radius--md)", border: swatchBorder, backgroundColor: "var(--theme--card)" }}>
							<h3 style={{ marginBottom: "12px" }}>{group.title}</h3>
							<div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
								{group.roles.map(({ surface, foreground }) => (
									<div key={surface} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
										<div
											style={{
												width: "44px",
												height: "28px",
												flexShrink: 0,
												display: "flex",
												alignItems: "center",
												justifyContent: "center",
												borderRadius: "var(--border-radius--sm)",
												backgroundColor: `var(${surface})`,
												color: foreground ? `var(${foreground})` : undefined,
												border: swatchBorder,
												fontSize: "12px",
												fontWeight: 600,
											}}
										>
											{foreground ? "Aa" : ""}
										</div>
										<code style={{ fontSize: "12px", fontFamily: "var(--font--mono)" }}>{surface}</code>
									</div>
								))}
							</div>
						</div>
					))}
				</div>
			</section>

			<section>
				<h2 style={{ marginBottom: "16px" }}>Typografie & Schriftgrößen</h2>
				<div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
					{TYPE_SCALE.map((scale) => (
						<div key={scale} style={{ display: "flex", alignItems: "baseline", gap: "16px" }}>
							<code style={{ width: "90px", fontSize: "12px", fontFamily: "var(--font--mono)", color: "var(--theme--muted-foreground)" }}>{scale}</code>
							<span style={{ fontSize: `var(--font--size-${scale})`, lineHeight: `var(--font--line-height-${scale})`, fontFamily: "var(--font--primary)" }}>Zeiterfassung für Projekt-Aufgaben (01:45 Std.)</span>
						</div>
					))}
					<div style={{ display: "flex", alignItems: "baseline", gap: "16px", marginTop: "8px" }}>
						<code style={{ width: "90px", fontSize: "12px", fontFamily: "var(--font--mono)", color: "var(--theme--muted-foreground)" }}>mono</code>
						<span style={{ fontFamily: "var(--font--mono)", fontSize: "var(--font--size-md)" }}>02:30:00 · 1.250 EUR</span>
					</div>
				</div>
			</section>

			<section>
				<h2 style={{ marginBottom: "16px" }}>Shadows</h2>
				<div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
					{SHADOWS.map((token) => (
						<div key={token} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
							<div style={{ width: "100px", height: "100px", flexShrink: 0, borderRadius: "var(--border-radius--sm)", boxShadow: `var(${token})`, backgroundColor: "var(--theme--card)" }} />
							<code style={{ fontSize: "12px", fontFamily: "var(--font--mono)" }}>{token}</code>
						</div>
					))}
				</div>
			</section>
		</div>
	);
}

const meta: Meta<typeof TokensShowcase> = {
	component: TokensShowcase,
	tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof TokensShowcase>;

export const Overview: Story = {};
