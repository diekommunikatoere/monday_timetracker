// components/ui/buttons/IconButton.tsx
// Square icon-only action button mapping variant to CSS module classes.

"use client";

import { ActionIcon } from "@mantine/core";

import { IconButtonProps } from "./types";

import styles from "@/components/styles/ui/buttons/IconGroup.module.css";

/**
 * Icon-only action button built on Mantine's `ActionIcon`.
 *
 * Translates the semantic `variant` prop into a concrete CSS-module class
 * from `IconGroup.module.css`. **The mapping is intentional and explicit** —
 * `variant` is the design-system enum, while the resolved `buttonVariant`
 * is the internal class key:
 *   - `primary`        → `buttonPrimary`
 *   - `secondary`      → `buttonSecondary`
 *   - `destructive`   → `buttonDestructive`
 *   - `outline`       → `buttonOutline`
 *   - `ghost`         → `buttonGhost`
 *   - `muted`         → `buttonMuted`
 *
 * Both the base `iconButton` class and the resolved variant class are applied
 * via the `root` `classNames` slot. `onClick` and all remaining
 * {@link IconButtonProps} are spread onto `ActionIcon`, so `href`, `size`,
 * `aria-label`, etc. pass through unchanged.
 *
 * @param props                - {@link IconButtonProps} for the button.
 * @param props.variant        - Semantic color variant; defaults to `default`.
 * @param props.onClick        - Click handler forwarded to `ActionIcon`.
 * @returns An `ActionIcon` element styled with the design-system icon-button classes.
 */
export function IconButton({ children, variant = "primary", onClick, component, href, ...props }: IconButtonProps) {
	const buttonClass = [styles.iconButton, styles[variant], props.className].filter(Boolean).join(" ");

	return (
		<ActionIcon classNames={{ root: `${buttonClass}` }} onClick={onClick} component={component} href={href} {...props}>
			{children}
		</ActionIcon>
	);
}

export default IconButton;
