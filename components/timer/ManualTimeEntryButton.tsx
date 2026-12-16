// components/timer/ManualTimeEntryButton.tsx
// Primary button that opens the manual time-entry modal.

import { ActionIcon, Tooltip } from "@mantine/core";

import { Icon } from "@/components";

/**
 * A primary call-to-action button labelled "Zeit eintragen" ("Enter time")
 * wrapped in a Mantine `Tooltip`. It is used to open the manual time-entry
 * modal from the timer UI. The button carries `aria-label` /
 * `aria-controls="manualTimeEntryModal"` for screen-reader users and renders
 * an "add" glyph via {@link Icon}.
 *
 * @param props.onClick - Click handler, normally wired to open the entry modal.
 * @returns A `Tooltip`-wrapped primary `Button` with an add icon.
 */
export default function ManualTimeEntryButton(props: { onClick: () => void }) {
	return (
		<Tooltip label="Manuell Zeit eintragen" position="top" withArrow>
			<ActionIcon onClick={props.onClick} aria-label="Manuelle Zeiteingabe" aria-controls="manualTimeEntryModal" size="lg">
				<Icon name="add" size={18} weight="bold" />
			</ActionIcon>
		</Tooltip>
	);
}
