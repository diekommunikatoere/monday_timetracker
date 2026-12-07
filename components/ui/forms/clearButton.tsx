// components/ui/forms/clearButton.tsx
// Shared default clear-button styling so Select/DatePicker's native Mantine
// clear button renders identically to Input's hand-built one — both resolve
// to the same `iconButton` base class from IconGroup.module.css.

import { Icon } from "@/components/ui/icons/Icon";

import buttonStyles from "@/components/styles/ui/buttons/IconGroup.module.css";

/**
 * Mantine's internal `InputClearButton` (used by both `Select`'s Combobox
 * clear button and `DatePicker`'s `PickerInputBase` clear button) always
 * injects `style={{ pointerEvents: "all", background: "var(--input-bg)" }}`
 * on the button, which as an inline style beats our class background-color
 * regardless of CSS specificity. It re-spreads the caller's
 * raw `style` object last, so supplying our own `style` here replaces
 * Mantine's entirely (not a merge) — omitting `background` keeps the DOM node
 * free of any inline background, letting the class's base/`:hover`
 * background apply. `classNames.root` combines the `iconButton` base class with
 * the `secondary` variant class, both from `IconGroup.module.css`.
 * `pointerEvents: "all"` is kept to preserve Mantine's default (the button can
 * otherwise sit in a `pointerEvents: "none"` zone).
 */
export const defaultClearButtonProps = {
	icon: <Icon name="close" size={18} />,
	classNames: { root: `${buttonStyles.iconButton} ${buttonStyles.secondary}` },
	style: { pointerEvents: "all" as const },
};
