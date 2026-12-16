// components/ui/icons/types.ts
// Shared prop types for the icon design-system components.

/**
 * Props accepted by the {@link Icon} component in `ui/icons/Icon.tsx`.
 *
 * `name` is a loose string, not a union: it is a Google Material Symbols icon
 * name in `snake_case` (e.g. `"add"`, `"chevron_left"`, `"play_arrow"`), written
 * verbatim as the glyph's text and resolved by the webfont's ligatures. There is
 * no validation, so an unknown name renders as literal text.
 *
 * @property name      - Material Symbols icon name; **required**.
 * @property size      - Pixel size, applied as the `font-size`; defaults to `24`.
 * @property color     - Any CSS color string; defaults to `"currentColor"`.
 * @property weight    - `"default"` (`wght` 400) or `"bold"` (`wght` 700); defaults to `"default"`.
 * @property filled    - When true, sets the `FILL` axis to `1` for the solid variant; defaults to `false`.
 * @property opsz      - Optical-size axis value as a **number**; defaults to `24`.
 * @property className - Extra class names appended to the `<span>`.
 */
export interface IconProps {
	name: string;
	size?: number;
	color?: string;
	weight?: "default" | "bold";
	filled?: boolean;
	opsz?: number;
	className?: string;
}
