// components/ui/theme/palette.ts
// Single source of truth for the brand color ramps, shared by the CSS variable resolver and the Mantine theme.

/** Ramp step keys in lightness order: `50` is the lightest, `950` the darkest. */
export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

/** One of the eleven ramp steps, e.g. `500`. */
export type RampStep = (typeof RAMP_STEPS)[number];

/** A color ramp: hex value per {@link RampStep}. */
export type Ramp = Record<RampStep, string>;

/** Builds a {@link Ramp} from eleven hex values ordered lightest (`50`) to darkest (`950`). */
function ramp(values: readonly [string, string, string, string, string, string, string, string, string, string, string]): Ramp {
	return Object.fromEntries(RAMP_STEPS.map((step, index) => [step, values[index]])) as Ramp;
}

/**
 * Brand color ramps. Names follow the brand: `tertiary` is the warm olive-grey
 * that serves as the neutral of the theme. Every ramp runs light to dark
 * (`50` lightest, `950` darkest), the same direction as Tailwind and shadcn.
 */
export const palette = {
	primary: ramp(["#FFF7FA", "#FFD4E4", "#FFAFCE", "#FF86B7", "#FC579D", "#E92786", "#C9006D", "#A10053", "#7A003C", "#550028", "#320015"]),
	secondary: ramp(["#FFF9E0", "#FFDB71", "#FBBB39", "#DFA220", "#C18B0B", "#A47400", "#885F00", "#6C4B00", "#513700", "#372400", "#1F1200"]),
	tertiary: ramp(["#F8F8F7", "#E1E0D7", "#C8C6B7", "#AFAE9A", "#989680", "#7F7E6A", "#696756", "#535143", "#3E3C31", "#292820", "#161510"]),
	success: ramp(["#F3FBF5", "#B9EBC7", "#80D89C", "#4DC27A", "#1AAA5E", "#009049", "#007739", "#005E2A", "#00461D", "#002F11", "#001906"]),
	error: ramp(["#FFF7F7", "#FFD5D4", "#FFB2B1", "#FF8B8D", "#FE5D67", "#EC3049", "#CF002F", "#A6001B", "#7E000E", "#580006", "#340002"]),
} as const satisfies Record<string, Ramp>;

/** Name of a ramp in {@link palette}. */
export type PaletteName = keyof typeof palette;

/** Brand constants that sit between ramp steps (e.g. the exact logo pink). */
export const brand = {
	primary: "#DB007A",
	secondary: "#FFBE3D",
	tertiary: "#92907B",
	success: "#19AA5E",
	error: "#DB0037",
} as const satisfies Record<PaletteName, string>;

/**
 * Converts a {@link Ramp} to the ten-entry tuple Mantine expects (index `0`
 * lightest, `9` darkest) using steps `50`-`900`.
 *
 * @param source - The ramp to convert.
 * @param brandShade - Optional `[index, hex]` pair that replaces one entry so the exact brand color is a Mantine shade.
 */
export function toMantineTuple(source: Ramp, brandShade?: readonly [number, string]): [string, string, string, string, string, string, string, string, string, string] {
	const tuple = RAMP_STEPS.slice(0, 10).map((step) => source[step]);
	if (brandShade) tuple[brandShade[0]] = brandShade[1];
	return tuple as [string, string, string, string, string, string, string, string, string, string];
}
