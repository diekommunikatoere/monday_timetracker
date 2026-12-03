// components/ui/theme/theme.ts
// Shared Mantine theme configuration consumed by both RootLayout and Storybook.

import { createTheme } from "@mantine/core";

import { brand, palette, toMantineTuple } from "./palette";

const primary = toMantineTuple(palette.primary, [6, brand.primary]);
const secondary = toMantineTuple(palette.secondary);
const tertiary = toMantineTuple(palette.tertiary);
const success = toMantineTuple(palette.success);
const error = toMantineTuple(palette.error);

/**
 * Application Mantine theme. Every palette is generated from {@link palette},
 * the same source as the `--color--*` CSS variables, so `c="dki-error"` and
 * `var(--color--error-600)` always agree. Mantine's built-in `red`, `yellow`,
 * `green`, `gray` and `dark` palettes are replaced with the brand ramps so
 * stock props such as `<Alert color="yellow">` or `<Badge color="gray">`
 * pick up the brand colors. Radii and fonts reference the design-system
 * variables. Paired with {@link themeTokens} (`cssVariablesResolver`) in `MantineProvider`.
 */
export const theme = createTheme({
	colors: {
		"dki-primary": primary,
		"dki-secondary": secondary,
		"dki-tertiary": tertiary,
		"dki-success": success,
		"dki-error": error,
		red: error,
		yellow: secondary,
		green: success,
		gray: tertiary,
		dark: [palette.tertiary[100], palette.tertiary[200], palette.tertiary[300], palette.tertiary[400], palette.tertiary[500], palette.tertiary[600], palette.tertiary[700], palette.tertiary[800], palette.tertiary[900], palette.tertiary[950]],
	},
	primaryColor: "dki-primary",
	primaryShade: 6,
	black: "#282616",
	white: "#ffffff",
	fontFamily: "var(--font--primary)",
	fontFamilyMonospace: "var(--font--mono)",
	headings: { fontFamily: "var(--font--headlines)" },
	radius: {
		sm: "var(--border-radius--sm)",
		md: "var(--border-radius--md)",
		lg: "var(--border-radius--lg)",
		xl: "var(--border-radius--xl)",
	},
	defaultRadius: "sm",
	other: {},
});
