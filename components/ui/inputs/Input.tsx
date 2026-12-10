// components/ui/inputs/Input.tsx
// TextInput with an optional clear button.

"use client";

import { Input as MantineInput, TextInput, Tooltip } from "@mantine/core";
import React from "react";

import { InputProps } from "./types";

/**
 * Mantine `TextInput` plus a clear button. Styling comes from the theme
 * (`Input` and `InputClearButton` entries in `ui/theme/theme.ts`); use plain
 * `TextInput` from `@mantine/core` when no clear button is needed.
 *
 * `TextInput` has no native clear affordance (unlike the Combobox-based
 * `Select`/`DatePickerInput`), so `clearable` renders Mantine's `Input.ClearButton`
 * into `rightSection` whenever `value` is non-empty, wrapped in a tooltip.
 * Otherwise the caller's own `rightSection` is shown.
 *
 * @param props                  - {@link InputProps} for the field.
 * @param props.clearable        - Shows the clear button when `value` is non-empty.
 * @param props.onClear          - Click handler for the clear button; required for `clearable` to do anything.
 * @param props.clearButtonLabel - Aria-label and tooltip text for the clear button.
 * @returns A Mantine `TextInput`.
 */
export const Input: React.FC<InputProps> = ({ clearable, onClear, clearButtonLabel = "Eingabe löschen", rightSection, rightSectionPointerEvents, value, ...props }) => {
	const showClearButton = clearable && !!value;

	return (
		<TextInput
			value={value}
			rightSection={
				showClearButton ? (
					<Tooltip label={clearButtonLabel} position="top" withArrow openDelay={400}>
						<MantineInput.ClearButton onClick={onClear} aria-label={clearButtonLabel} />
					</Tooltip>
				) : (
					rightSection
				)
			}
			rightSectionPointerEvents={showClearButton ? "auto" : rightSectionPointerEvents}
			{...props}
		/>
	);
};
