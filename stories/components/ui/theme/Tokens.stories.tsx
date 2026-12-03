import { useMantineTheme } from "@mantine/core";

import { themeTokens } from "@/components/ui/theme/tokens";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const COLOR_RAMPS = ["accent", "neutral", "warning", "error", "success"] as const;
const RAMP_STEPS = [0, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950, 1000] as const;

const SEMANTIC_GROUPS: Array<{ title: string; tokens: string[] }> = [
	{
		title: "Hintergründe & Flächen",
		tokens: ["--color--background-primary", "--color--background-secondary", "--color--background-disabled", "--color--surface-primary", "--color--surface-secondary", "--color--background-success", "--color--background-error"],
	},
	{
		title: "Text & Icons",
		tokens: ["--color--text-primary", "--color--text-secondary", "--color--text-disabled", "--color--text-placeholder", "--color--text-link", "--color--icon"],
	},
	{
		title: "Buttons & Rahmen",
		tokens: ["--color--button-primary-bg", "--color--button-secondary-bg", "--color--button-tertiary-bg", "--color--button-primary-muted-bg", "--color--button-warning-bg", "--color--border-ui", "--color--border-layout", "--color--border-error", "--color--border-success"],
	},
	{
		title: "Shadows",
		tokens: ["--box-shadow--xs", "--box-shadow--sm", "--box-shadow--md", "--box-shadow--lg", "--box-shadow--primary", "--box-shadow--secondary", "--box-shadow--error", "--box-shadow--success", "--mantine-shadow-xs", "--mantine-shadow-sm", "--mantine-shadow-md", "--mantine-shadow-lg", "--mantine-shadow-xl"],
	},
];

const TYPE_SCALE = ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"] as const;

function TokensShowcase() {
	const mantineTheme = useMantineTheme();
	const resolvedTokens = themeTokens(mantineTheme);

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
			<section>
				<h2 style={{ marginBottom: "16px" }}>Farbpaletten (50 - 950)</h2>
				<div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
					{COLOR_RAMPS.map((ramp) => (
						<div key={ramp}>
							<div style={{ fontWeight: 600, marginBottom: "8px", textTransform: "capitalize" }}>{ramp}</div>
							<div style={{ display: "grid", gridTemplateColumns: "repeat(13, minmax(64px, 1fr))", gap: "8px" }}>
								{RAMP_STEPS.map((step) => {
									const varName = `--theme--${ramp}-${step}`;
									const hex = resolvedTokens.variables[varName];
									return (
										<div key={varName} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
											<div
												style={{
													height: "44px",
													borderRadius: "var(--border-radius--sm)",
													backgroundColor: `var(${varName})`,
													border: "1px solid var(--color--border-layout)",
												}}
											/>
											<span style={{ fontSize: "11px", fontFamily: "var(--font--mono)" }}>{step}</span>
											<span style={{ fontSize: "11px", color: "var(--color--text-secondary)", fontFamily: "var(--font--mono)" }}>{hex}</span>
										</div>
									);
								})}
							</div>
						</div>
					))}
				</div>
			</section>

			<section>
				<h2 style={{ marginBottom: "16px" }}>Semantische Tokens (aktuelles Theme)</h2>
				<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
					{SEMANTIC_GROUPS.map((group) => (
						<div
							key={group.title}
							style={{
								padding: "16px",
								borderRadius: "var(--border-radius--md)",
								border: "1px solid var(--color--border-layout)",
								backgroundColor: "var(--color--background-secondary)",
							}}
						>
							<h3 style={{ marginBottom: "12px" }}>{group.title}</h3>
							<div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
								{group.tokens.map((token) => (
									<div key={token} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
										<div
											style={{
												width: "28px",
												height: "28px",
												flexShrink: 0,
												borderRadius: "var(--border-radius--sm)",
												backgroundColor: `var(${token})`,
												border: "1px solid var(--color--border-ui)",
											}}
										/>
										<code style={{ fontSize: "12px", fontFamily: "var(--font--mono)" }}>{token}</code>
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
							<code style={{ width: "90px", fontSize: "12px", fontFamily: "var(--font--mono)", color: "var(--color--text-secondary)" }}>
								{scale} ({resolvedTokens.variables[`--font--size-${scale}`]})
							</code>
							<span
								style={{
									fontSize: `var(--font--size-${scale})`,
									lineHeight: `var(--font--line-height-${scale})`,
									fontFamily: "var(--font--primary)",
								}}
							>
								Zeiterfassung für Projekt-Aufgaben (01:45 Std.)
							</span>
						</div>
					))}
					<div style={{ display: "flex", alignItems: "baseline", gap: "16px", marginTop: "8px" }}>
						<code style={{ width: "90px", fontSize: "12px", fontFamily: "var(--font--mono)", color: "var(--color--text-secondary)" }}>mono</code>
						<span style={{ fontFamily: "var(--font--mono)", fontSize: "var(--font--size-md)" }}>02:30:00 · 1.250 EUR</span>
					</div>
				</div>
			</section>

			<section>
				<h2 style={{ marginBottom: "16px" }}>Shadows</h2>
				<div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
					{[
						"--box-shadow--xs",
						"--box-shadow--sm",
						"--box-shadow--md",
						"--box-shadow--lg",
						"--box-shadow--primary",
						"--box-shadow--secondary",
						"--box-shadow--error",
						"--box-shadow--success",
						"--mantine-shadow-xs",
						"--mantine-shadow-sm",
						"--mantine-shadow-md",
						"--mantine-shadow-lg",
						"--mantine-shadow-xl",
					].map((token) => (
						<div key={token} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
							<div
								style={{
									width: "100px",
									height: "100px",
									flexShrink: 0,
									borderRadius: "var(--border-radius--sm)",
									boxShadow: `var(${token})`,
									backgroundColor: "var(--color--background-secondary)",
								}}
							/>
							<code style={{ fontSize: "12px", fontFamily: "var(--font--mono)" }}>{token}</code>
						</div>
					))}
				</div>
			</section>
		</div>
	);
}

const meta: Meta<typeof TokensShowcase> = {
	title: "UI/Theme/Tokens",
	component: TokensShowcase,
	tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof TokensShowcase>;

export const Overview: Story = {};
