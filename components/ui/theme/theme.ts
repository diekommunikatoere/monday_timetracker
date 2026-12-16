// components/ui/theme/theme.ts
// Shared Mantine theme configuration consumed by both RootLayout and Storybook.

import { createTheme } from "@mantine/core";
/* Mantine component imports */
import { Button, ActionIcon, SegmentedControl, Pagination, Input, Select, MultiSelect, TreeSelect, Switch, Modal, Card, Menu, Table } from "@mantine/core";
import { type InputClearButtonProps } from "@mantine/core";
import { DatePickerInput, WeekPicker } from "@mantine/dates";
import { createElement } from "react";

import { Icon } from "../icons/Icon";
import { brand, palette, toMantineTuple } from "./palette";

/* Custom style imports */
import buttonClasses from "@/components/styles/ui/buttons/Button.module.css";
import datePickerClasses from "@/components/styles/ui/inputs/DatePicker.module.css";
import inputClass from "@/components/styles/ui/inputs/Input.module.css";
import segementedControlClasses from "@/components/styles/ui/inputs/SegmentedControl.module.css";
import selectClasses from "@/components/styles/ui/inputs/Select.module.css";
import treeSelectClasses from "@/components/styles/ui/inputs/TreeSelect.module.css";
import cardClasses from "@/components/styles/ui/layout/Card.module.css";
import menuClasses from "@/components/styles/ui/menu/Menu.module.css";
import modalClasses from "@/components/styles/ui/modals/Modal.module.css";
import paginationClasses from "@/components/styles/ui/tables/Pagination.module.css";
import tableClasses from "@/components/styles/ui/tables/Table.module.css";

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
	cursorType: "pointer",
	components: {
		Button: Button.extend({
			classNames: { root: buttonClasses.button },
			defaultProps: { variant: "primary", radius: "sm" },
		}),
		ActionIcon: ActionIcon.extend({
			classNames: { root: buttonClasses.button },
			defaultProps: { variant: "primary" },
		}),
		SegmentedControl: SegmentedControl.extend({
			classNames: { root: segementedControlClasses.segmentedControl, label: segementedControlClasses.label, indicator: segementedControlClasses.indicator, innerLabel: segementedControlClasses.innerLabel },
			defaultProps: { radius: "md" },
		}),
		Pagination: Pagination.extend({
			classNames: { root: paginationClasses.pagination, control: paginationClasses.control, dots: paginationClasses.dots },
			defaultProps: { radius: "sm" },
		}),
		Input: Input.extend({
			classNames: { input: inputClass.input },
		}),
		InputClearButton: Input.ClearButton.extend({
			defaultProps: {
				variant: "secondary",
				classNames: { root: buttonClasses.button },
				// `icon` isn't in InputClearButtonProps, but Input.ClearButton forwards all props
				// to CloseButton, which renders `icon` in place of its default X.
				icon: createElement(Icon, { name: "close", size: 18 }),
				style: { pointerEvents: "all" },
			} as Partial<InputClearButtonProps>,
		}),
		Select: Select.extend({
			classNames: { option: selectClasses.option, dropdown: selectClasses.dropdown },
		}),
		MultiSelect: MultiSelect.extend({
			classNames: { option: selectClasses.option, dropdown: selectClasses.dropdown },
		}),
		TreeSelect: TreeSelect.extend({
			classNames: { option: treeSelectClasses.option, dropdown: selectClasses.dropdown },
		}),
		DatePickerInput: DatePickerInput.extend({
			classNames: { day: datePickerClasses.day },
			// The calendar dropdown is a Popover, not a DatePickerInput styles part. Note: a caller
			// passing its own `popoverProps` replaces this default rather than merging with it.
			defaultProps: { popoverProps: { classNames: { dropdown: datePickerClasses.dropdown } } },
		}),
		// Inline week calendar (Auswertung toolbar popover): same day look as DatePickerInput.
		WeekPicker: WeekPicker.extend({
			classNames: { day: datePickerClasses.day },
		}),
		Modal: Modal.extend({
			classNames: { root: modalClasses.root, header: modalClasses.header, title: modalClasses.title, body: modalClasses.body },
		}),
		Switch: Switch.extend({
			defaultProps: { withThumbIndicator: false },
		}),
		Card: Card.extend({
			classNames: { root: cardClasses.root },
		}),
		// Destructive items opt in with `mod="destructive"` (renders `data-destructive`).
		Menu: Menu.extend({
			classNames: { dropdown: menuClasses.dropdown, item: menuClasses.item },
		}),
		// Static look only. Row hover comes from Mantine's `highlightOnHover`, which a table
		// sets only when its rows are interactive; row states (`selected`, …) stay per component.
		Table: Table.extend({
			classNames: { table: tableClasses.table, thead: tableClasses.thead, tfoot: tableClasses.tfoot, th: tableClasses.th },
		}),
	},
});
