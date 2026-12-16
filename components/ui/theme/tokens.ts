// components/ui/theme/tokens.ts
// Design-system theme tokens mapped to CSS custom properties via Mantine's resolver.

import { CSSVariablesResolver } from "@mantine/core";

import { brand, palette, PaletteName, RAMP_STEPS, RampStep } from "./palette";

/** `var()` reference to a ramp step, e.g. `ramp("tertiary", 900)` → `var(--color--tertiary-900)`. */
const ramp = (name: PaletteName, step: RampStep) => `var(--color--${name}-${step})`;

const WHITE = "var(--color--white)";
const BLACK = "var(--color--black)";

/** Every ramp step plus the brand constant of each ramp as `--color--<name>-<step>` / `--color--<name>`. */
const colorPrimitives = Object.fromEntries((Object.keys(palette) as PaletteName[]).flatMap((name) => [...RAMP_STEPS.map((step) => [`--color--${name}-${step}`, palette[name][step]]), [`--color--${name}`, brand[name]]]));

/**
 * Semantic color roles for the light scheme. Role names follow shadcn/ui:
 * a surface token `X` is always paired with the text color `X-foreground`
 * that is legible on it.
 */
const lightRoles = {
	"--theme--background": WHITE,
	"--theme--foreground": ramp("tertiary", 900),

	"--theme--surface": ramp("tertiary", 50),
	"--theme--card": ramp("tertiary", 100),
	"--theme--card-foreground": "var(--theme--foreground)",
	"--theme--popover": WHITE,
	"--theme--popover-foreground": "var(--theme--foreground)",

	"--theme--primary": "var(--color--primary)",
	"--theme--primary-foreground": WHITE,
	"--theme--secondary": ramp("tertiary", 100),
	"--theme--secondary-foreground": "var(--theme--foreground)",
	"--theme--muted": ramp("tertiary", 100),
	"--theme--muted-foreground": ramp("tertiary", 700),
	"--theme--accent": ramp("tertiary", 200),
	"--theme--accent-foreground": "var(--theme--foreground)",

	"--theme--destructive": ramp("error", 600),
	"--theme--destructive-foreground": WHITE,
	"--theme--success": ramp("success", 600),
	"--theme--success-foreground": WHITE,
	"--theme--warning": "var(--color--secondary)",
	"--theme--warning-foreground": ramp("tertiary", 950),

	"--theme--primary-subtle": ramp("primary", 100),
	"--theme--primary-subtle-foreground": ramp("primary", 950),
	"--theme--destructive-subtle": ramp("error", 100),
	"--theme--destructive-subtle-foreground": ramp("error", 950),
	"--theme--success-subtle": ramp("success", 100),
	"--theme--success-subtle-foreground": ramp("success", 950),
	"--theme--warning-subtle": ramp("secondary", 100),
	"--theme--warning-subtle-foreground": ramp("secondary", 950),

	"--theme--selected": ramp("secondary", 200),

	"--theme--border": ramp("tertiary", 200),
	"--theme--input": ramp("tertiary", 500),
	"--theme--ring": ramp("primary", 500),
	"--theme--overlay": "rgb(from var(--color--tertiary-100) r g b / 0.7)",
	"--theme--link": ramp("primary", 700),
	// Error text and error accents (input border, required asterisk) on background, card and popover.
	// `destructive` is a fill for white text; as text it is too weak on the dark surfaces.
	"--theme--destructive-text": ramp("error", 700),
};

/** Semantic color roles for the dark scheme. Same keys as {@link lightRoles}. */
const darkRoles: typeof lightRoles = {
	"--theme--background": BLACK,
	"--theme--foreground": ramp("tertiary", 100),

	"--theme--surface": ramp("tertiary", 950),
	"--theme--card": ramp("tertiary", 900),
	"--theme--card-foreground": "var(--theme--foreground)",
	"--theme--popover": ramp("tertiary", 900),
	"--theme--popover-foreground": "var(--theme--foreground)",

	"--theme--primary": "var(--color--primary)",
	"--theme--primary-foreground": WHITE,
	"--theme--secondary": ramp("tertiary", 700),
	"--theme--secondary-foreground": "var(--theme--foreground)",
	"--theme--muted": ramp("tertiary", 800),
	"--theme--muted-foreground": ramp("tertiary", 300),
	"--theme--accent": ramp("tertiary", 800),
	"--theme--accent-foreground": "var(--theme--foreground)",

	"--theme--destructive": ramp("error", 600),
	"--theme--destructive-foreground": WHITE,
	"--theme--success": ramp("success", 500),
	"--theme--success-foreground": WHITE,
	"--theme--warning": ramp("secondary", 500),
	"--theme--warning-foreground": ramp("tertiary", 950),

	"--theme--primary-subtle": ramp("primary", 800),
	"--theme--primary-subtle-foreground": ramp("primary", 50),
	"--theme--destructive-subtle": ramp("error", 800),
	"--theme--destructive-subtle-foreground": ramp("error", 50),
	"--theme--success-subtle": ramp("success", 800),
	"--theme--success-subtle-foreground": ramp("success", 50),
	"--theme--warning-subtle": ramp("secondary", 800),
	"--theme--warning-subtle-foreground": ramp("secondary", 50),

	"--theme--selected": ramp("secondary", 800),

	"--theme--border": ramp("tertiary", 600),
	"--theme--input": ramp("tertiary", 500),
	"--theme--ring": ramp("primary", 500),
	"--theme--overlay": "rgb(from var(--color--tertiary-900) r g b / 0.7)",
	"--theme--link": ramp("primary", 300),
	"--theme--destructive-text": ramp("error", 300),
};

/**
 * Points Mantine's own semantic color variables at the design-system roles so
 * any Mantine component (`Text c="dimmed"`, `Alert`, `Menu`, `Popover`, …)
 * follows the theme without a per-component override. Identical in both
 * schemes because the roles themselves switch.
 */
const mantineBridge = {
	"--mantine-color-body": "var(--theme--background)",
	"--mantine-color-text": "var(--theme--foreground)",
	"--mantine-color-bright": "var(--theme--foreground)",
	"--mantine-color-dimmed": "var(--theme--muted-foreground)",
	"--mantine-color-placeholder": "var(--theme--muted-foreground)",
	"--mantine-color-error": "var(--theme--destructive-text)",
	"--mantine-color-anchor": "var(--theme--link)",
	"--mantine-color-default": "var(--theme--background)",
	"--mantine-color-default-hover": "var(--theme--accent)",
	"--mantine-color-default-color": "var(--theme--foreground)",
	"--mantine-color-default-border": "var(--theme--input)",
	"--mantine-color-disabled": "var(--theme--muted)",
	"--mantine-color-disabled-color": "var(--theme--muted-foreground)",
	"--mantine-color-disabled-border": "var(--theme--border)",
};

/**
 * Mantine `CSSVariablesResolver` that exposes the design-system tokens as CSS
 * custom properties.
 *
 * Wired into the app in `app/layout.tsx` (and Storybook) through
 * `MantineProvider`'s `cssVariablesResolver`. Two layers:
 *
 * - **`--color--*` (primitives)** — theme-independent, emitted on `:root`
 *   through `variables`. The ramps `primary`, `secondary`, `tertiary`
 *   (the brand neutral), `success` and `error` run from `50` (lightest) to
 *   `950` (darkest), each with an un-stepped brand constant
 *   (`--color--primary`, …), plus `--color--white` / `--color--black`.
 *   Defined once in `palette.ts`. Components never read these directly.
 *
 * - **`--theme--*` (semantic roles)** — shadcn-style roles (`background`,
 *   `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`,
 *   `accent`, `destructive`, `success`, `warning`, `*-subtle`, `selected`,
 *   `border`, `input`, `ring`, `overlay`, `link`, `destructive-text`; surfaces are paired with
 *   `-foreground`). Emitted per scheme through `light` and `dark`, so the
 *   same component CSS is correct in both themes. Hover and active states
 *   are derived in component CSS with `color-mix()`, not stored as tokens.
 *
 * Also emitted: the font stacks and scale (`--font--*`), radii
 * (`--border-radius--*`), shadows (`--box-shadow--*`), transitions
 * (`--transition--*`), `--opacity--disabled`, and a bridge that points
 * Mantine's `--mantine-color-*` semantic variables at the roles.
 *
 * @param theme - The active Mantine theme (unused; tokens are fully self-contained).
 * @returns The resolver result with `variables`, `light` and `dark` token maps.
 */
export const themeTokens: CSSVariablesResolver = (theme) => ({
	variables: {
		...colorPrimitives,
		"--color--white": "#ffffff",
		"--color--black": "#000000",

		"--font--primary": '"Gibson", -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", sans-serif',
		"--font--headlines": '"Gibson", -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", sans-serif',
		"--font--body": '"Gill Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", sans-serif',
		"--font--mono": '"Geist Mono", monospace',

		"--font--size-xs": "12px",
		"--font--line-height-xs": "18px",
		"--font--size-sm": "14px",
		"--font--line-height-sm": "21px",
		"--font--size-md": "16px",
		"--font--line-height-md": "24px",
		"--font--size-lg": "18px",
		"--font--line-height-lg": "27px",
		"--font--size-xl": "20px",
		"--font--line-height-xl": "30px",
		"--font--size-xxl": "24px",
		"--font--line-height-xxl": "36px",
		"--font--size-xxxl": "32px",
		"--font--line-height-xxxl": "48px",

		"--font--weight-regular": "400",
		"--font--weight-medium": "500",
		"--font--weight-bold": "700",

		"--border-radius--sm": "4px",
		"--border-radius--md": "8px",
		"--border-radius--lg": "12px",
		"--border-radius--xl": "16px",

		"--box-shadow--2xs": "0 1px rgb(0 0 0 / 0.05)",
		"--box-shadow--xs": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
		"--box-shadow--sm": "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
		"--box-shadow--md": "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
		"--box-shadow--lg": "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
		"--box-shadow--xl": "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
		"--box-shadow--2xl": "0 25px 50px -12px rgb(0 0 0 / 0.25)",
		"--inset-shadow--2xs": "inset 0 1px rgb(0 0 0 / 0.05)",
		"--inset-shadow--xs": "inset 0 1px 1px rgb(0 0 0 / 0.05)",
		"--inset-shadow--sm": "inset 0 2px 4px rgb(0 0 0 / 0.05)",

		"--transition--fast": "all 0.1s ease-in-out",
		"--transition--medium": "all 0.25s ease-in-out",
		"--transition--slow": "all 0.5s ease-in-out",

		"--opacity--disabled": "0.5",
	},
	light: {
		...lightRoles,
		...mantineBridge,
	},
	dark: {
		...darkRoles,
		...mantineBridge,
	},
});
