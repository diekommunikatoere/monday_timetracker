// components/ui/inputs/types.ts
// Prop types for the form design-system components.

import { TextInputProps as MantineTextInputProps } from "@mantine/core";

/**
 * Props for the {@link Input} text field: Mantine's `TextInput` props plus the
 * clear button.
 */
export interface InputProps extends MantineTextInputProps {
	/** Shows a clear button (matching `Select`/`DatePickerInput`'s) in `rightSection` when there's a value. Mantine's `TextInput` has no native clear affordance, so this is built by hand — unlike `Select`/`DatePickerInput`, it renders whenever a value is present, since there's no separate Mantine gate to opt into. */
	clearable?: boolean;
	/** Called when the clear button is clicked. Required for `clearable` to do anything — this component doesn't own the value. */
	onClear?: () => void;
	/** Accessible label / tooltip text for the clear button. @default "Eingabe löschen" */
	clearButtonLabel?: string;
}
