// components/shared/time-entries/SaveShortcut.tsx
"use client";

import { Button, Group, Modal, Text } from "@mantine/core";
import { getHotkeyHandler } from "@mantine/hooks";
import { useState } from "react";

/**
 * Options for {@link useSaveShortcut}.
 *
 * @property onSave        - The modal's save handler, called once the shortcut is confirmed.
 * @property blockedReason - Why saving is not possible right now (the same rules as the Save
 *                           button, e.g. `saveBlockedReason`), or `undefined` when it is.
 * @property onBlocked     - Shows `blockedReason` inline (usually the modal's error setter).
 * @property disabled      - Turns the shortcut off, e.g. while saving or read-only.
 */
interface SaveShortcutOptions {
	onSave: () => void;
	blockedReason?: string;
	onBlocked: (reason: string) => void;
	disabled?: boolean;
}

/**
 * Ctrl/Cmd+Enter save shortcut with a confirmation step for the time-entry modals.
 *
 * The first mod+Enter anywhere in the modal opens a "Speichern bestätigen" dialog, or, when
 * saving is blocked, passes the reason to `onBlocked` and opens nothing. In the dialog a second
 * mod+Enter or "Speichern" calls `onSave`; Esc or "Abbrechen" returns to the form. Auto-repeat
 * keydowns are ignored, so holding the keys never confirms: the second press must be a new one.
 *
 * Spread `shortcutProps` on the time-entry `Modal` and render `confirmDialog` as its sibling,
 * never inside it: React events bubble through portals, so a keypress in the dialog would
 * otherwise reach the form's handler too. Pass `closeOnEscape={!confirming}` to that `Modal`,
 * since Mantine closes every open modal on Esc.
 *
 * @param options - See {@link SaveShortcutOptions}.
 * @returns `shortcutProps` (an `onKeyDown`), the `confirmDialog` node, and whether it is open.
 */
export function useSaveShortcut({ onSave, blockedReason, onBlocked, disabled = false }: SaveShortcutOptions) {
	const [confirming, setConfirming] = useState(false);
	const open = confirming && !disabled;

	const request = () => {
		if (disabled) return;
		if (blockedReason) {
			onBlocked(blockedReason);
			return;
		}
		setConfirming(true);
	};

	const cancel = () => setConfirming(false);

	const confirm = () => {
		setConfirming(false);
		if (!disabled) onSave();
	};

	const requestHotkey = getHotkeyHandler([["mod+Enter", request]]);
	const confirmHotkey = getHotkeyHandler([["mod+Enter", confirm]]);

	const confirmDialog = (
		<Modal
			opened={open}
			onClose={cancel}
			title="Speichern bestätigen"
			size="sm"
			centered
			onKeyDown={(event) => {
				if (event.repeat) {
					// Keys still held from the first press: not a second press. Also stop the
					// repeated Enter from activating the focused "Speichern" button.
					if (event.key === "Enter") event.preventDefault();
					return;
				}
				confirmHotkey(event);
			}}
		>
			<Text size="sm">Drücke erneut Strg/⌘ + Enter, um zu speichern.</Text>
			<Group justify="flex-end" mt="md">
				<Button variant="outline" onClick={cancel}>
					Abbrechen
				</Button>
				<Button onClick={confirm} data-autofocus>
					Speichern
				</Button>
			</Group>
		</Modal>
	);

	const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
		if (!event.repeat) requestHotkey(event);
	};

	return { shortcutProps: { onKeyDown }, confirmDialog, confirming: open };
}
