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
 * mod+Enter or "Speichern" calls `onSave`; Esc or "Abbrechen" returns to the form.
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

	const confirmDialog = (
		<Modal opened={open} onClose={cancel} title="Speichern bestätigen" size="sm" centered onKeyDown={getHotkeyHandler([["mod+Enter", confirm]])}>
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

	return { shortcutProps: { onKeyDown: getHotkeyHandler([["mod+Enter", request]]) }, confirmDialog, confirming: open };
}
