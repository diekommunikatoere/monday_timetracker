// components/ui/buttons/types.ts
// Shared prop types for the button design-system components.

import { ButtonProps as MantineButtonProps, ButtonGroupProps as MantineButtonGroupProps, ActionIconProps as MantineActionIconProps } from "@mantine/core";
import React from "react";

/**
 * Props for the {@link Button} component.
 *
 * Extends Mantine's `ButtonProps` with design-system affordances for icon
 * slots. Note that `onClick` here is typed as a no-argument handler (not
 * Mantine's `MouseEvent`-carrying signature) — callers should not rely on
 * receiving the event object.
 *
 * @property iconLeft  - Optional node rendered before the label (Mantine `leftSection`).
 * @property iconRight - Optional node rendered after the label (Mantine `rightSection`).
 * @property children  - Button label/content; **required**.
 * @property onClick   - Zero-argument click handler.
 * @property loading   - When true, shows Mantine's loading spinner.
 * @property disabled  - When true, disables the button.
 */
export type ButtonProps = MantineButtonProps & {
	iconLeft?: React.ReactNode;
	iconRight?: React.ReactNode;
	children: React.ReactNode;
	onClick?: () => void;
	loading?: boolean;
	disabled?: boolean;
	variant?: "primary" | "secondary" | "destructive" | "outline" | "ghost";
};

/**
 * Props for the {@link ButtonGroup} component.
 *
 * Adds nothing beyond Mantine's `ButtonGroupProps` except a **required**
 * `children` so the group is never rendered empty.
 *
 * @property children - The {@link Button} elements to lay out as a group.
 */
export type ButtonGroupProps = MantineButtonGroupProps & {
	children: React.ReactNode;
};

/**
 * Props for the {@link IconButton} component.
 *
 * Extends Mantine's `ActionIconProps` with the design-system `variant`
 * enum. Allowed `variant` values and their meaning:
 *   - `"primary"`       — primary brand color.
 *   - `"secondary"`     — secondary brand color.
 *   - `"destructive"`   — destructive action color.
 *   - `"outline"`       — outlined button style.
 *   - `"ghost"`         — ghost button style.
 *   - `"muted"`         — muted button style.
 *
 * @property children     - Icon content; **required**.
 * @property variant      - Semantic color variant; defaults to `default` when omitted.
 * @property onClick      - Click handler; receives the event (e.g. for `stopPropagation` when nested inside another clickable element).
 * @property href         - Optional URL; presence hints at anchor usage (see {@link IconLink} for a true link).
 */
export type IconButtonProps = MantineActionIconProps & {
	children: React.ReactNode;
	variant?: "primary" | "secondary" | "destructive" | "outline" | "ghost";
	onClick?: React.MouseEventHandler<HTMLButtonElement>;
	onMouseDown?: React.MouseEventHandler<HTMLButtonElement>;
	component?: React.FunctionComponent<any>;
	href?: string;
};

/**
 * Props for the {@link IconLink} component.
 *
 * Like {@link IconButtonProps} but `href` is **required** because the element
 * is always rendered as an anchor (`component="a"`). `variant` is not
 * supported here — links rely solely on the `icon-link` styles.
 *
 * @property children - Icon content; **required**.
 * @property href     - Destination URL; **required**.
 */
export type IconLinkProps = MantineActionIconProps & {
	children: React.ReactNode;
	href: string;
};
