// components/sidebar/ItemManualEntryModal.tsx
"use client";

import { Button, Group, Flex, Text, Modal } from "@mantine/core";
import { useState, useEffect } from "react";

import { useTimeEntryCommands } from "@/components/shared/hooks/useTimeEntryCommands";
import { PERMISSIONS } from "@/lib/permissions/keys";
import { getCurrentTimeString } from "@/lib/utils";
import { useUserStore } from "@/stores/userStore";

import { useAssignableUsers } from "../shared/hooks/useAssignableUsers";
import { useEntryEditSession } from "../shared/hooks/useEntryEditSession";
import { useHasPermission } from "../shared/hooks/useHasPermission";
import { useRoles } from "../shared/hooks/useRoles";
import { useTimeEntryForm } from "../shared/hooks/useTimeEntryForm";
import { useSaveShortcut } from "../shared/time-entries/SaveShortcut";
import { saveBlockedReason, validateTimeWindow } from "../shared/time-entries/timeEntryCommands";
import { TimeEntryFormFields } from "../shared/time-entries/TimeEntryFormFields";
import { UserSelect } from "../shared/UserSelect";

/**
 * Props for {@link ItemManualEntryModal}.
 *
 * The monday item context is supplied entirely by the parent — the modal does
 * not query monday itself for the item; it only fetches the selectable billing
 * `role`s.
 *
 * @property show           - Controls {@link Modal} visibility.
 * @property onClose        - Closes the modal (cancel / after a successful save).
 * @property itemId         - monday item (task) id the entry is logged against.
 * @property boardId        - monday board id owning the item.
 * @property itemName       - monday item display name (also used as `taskName`).
 * @property boardName      - monday board display name.
 * @property parentItemId   - Parent item id when the target is a subitem; optional.
 * @property parentItemName - Parent item display name; optional.
 * @property roleId         - Initial billing-role id (Supabase `role.id`).
 * @property roleName       - Initial billing-role display name.
 */
export interface ItemManualEntryModalProps {
	show: boolean;
	onClose: () => void;
	itemId: string;
	boardId: string;
	itemName: string;
	boardName: string;
	parentItemId?: string;
	parentItemName?: string;
	roleId?: string;
}

/**
 * Modal for manually logging a time entry against a specific monday item from
 * the item sidebar.
 *
 * Renders {@link TimeEntryFormFields} (date, start/end time, `HH:MM` duration,
 * comment, lock toggle, role selector, quick-adjust buttons). The selectable
 * roles are fetched via the shared {@link useRoles} hook (alphabetical,
 * active-only); the incoming `roleId` prop is adopted once and kept in local
 * state, re-syncing only when it is unset/empty.
 *
 * The manual-entry command saves the form with the sidebar's task. The modal
 * displays inline errors and closes only after success.
 *
 * Users holding `time_entries.manage_others` (monday admins implicitly) additionally get a
 * {@link UserSelect} (defaulting to themselves) to book the entry in someone else's name; the
 * chosen id is sent as `userId` and a hint names the target when it isn't the caller.
 *
 * @param props - Component props.
 * @returns A {@link Modal} titled "Zeit eintragen" with the form fields and save/cancel buttons.
 */
export function ItemManualEntryModal({ show, onClose, itemId, boardId, itemName, boardName, parentItemId, parentItemName, roleId }: ItemManualEntryModalProps) {
	const { values, anchor, durationLocked, handlers } = useTimeEntryForm({ initialAnchor: "end" });
	const timeError = validateTimeWindow(values);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// The time-window error shows only once the user tries to save (button or shortcut).
	const [saveAttempted, setSaveAttempted] = useState(false);
	const [selectedRoleId, setSelectedRoleId] = useState<string>(roleId);
	const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

	// Booking for other users (privileged only): the picker lists same-account profiles.
	const canManageOthers = useHasPermission(PERMISSIONS.MANAGE_OTHERS_ENTRIES);
	const { users, isLoading: loadingUsers } = useAssignableUsers();

	// Roles (alphabetical, active-only) — shared fetch, see useRoles.
	const { roles, isLoading: loadingRoles } = useRoles();

	const userProfile = useUserStore((state) => state.supabaseUser);
	const dirty = show && (values.duration !== "00:00" || values.comment !== "");
	useEntryEditSession(null, show, dirty);

	// Synchronize selectedRoleId with prop if it changes
	useEffect(() => {
		if (roleId && selectedRoleId === "") {
			setSelectedRoleId(roleId);
		}
	}, [roleId]);

	// Reset form when modal opens: default end-locked at "now" with zero duration.
	useEffect(() => {
		if (show) {
			const now = getCurrentTimeString();
			handlers.reset({ date: new Date(), duration: "00:00", startTime: now, endTime: now, comment: "" }, "end", false);
			setError(null);
			setSaveAttempted(false);
			setSelectedUserId(userProfile?.id ?? null);
		}
	}, [show]); // eslint-disable-line react-hooks/exhaustive-deps

	const targetUserId = selectedUserId ?? userProfile?.id ?? null;
	const targetUserName = users.find((user) => user.id === targetUserId)?.name ?? "Unbekannter Benutzer";

	const commands = useTimeEntryCommands();

	const task = { itemId, boardId, itemName, boardName, parentItemId, parentItemName };

	const handleSave = async () => {
		setSaveAttempted(true);
		if (timeError) return; // shown on its field
		if (!targetUserId) {
			setError("Bitte wähle einen Benutzer aus");
			return;
		}
		setIsSaving(true);
		setError(null);
		try {
			const result = await commands.createManual({ form: values, task, roleId: selectedRoleId, ownerId: targetUserId, asDraft: false });
			if (result.ok === true) {
				onClose();
			} else {
				setError(result.error);
			}
		} finally {
			setIsSaving(false);
		}
	};

	const { shortcutProps, confirmDialog, confirming } = useSaveShortcut({
		onSave: handleSave,
		blockedReason: saveBlockedReason({ form: values, task, roleId: selectedRoleId }, false),
		onBlocked: (reason) => {
			setSaveAttempted(true);
			if (!timeError) setError(reason);
		},
		disabled: isSaving,
	});

	return (
		<>
			<Modal opened={show} onClose={onClose} closeOnEscape={!confirming} size={"lg"} title="Zeit eintragen" {...shortcutProps}>
				<Flex direction="column" gap="md">
					{error && <Text c="red">{error}</Text>}

					<Flex direction="column" gap="xs" p="xs" style={{ backgroundColor: "var(--theme--card)", border: "1px solid var(--theme--border)", borderRadius: "4px" }}>
						<Text size="xs" c="var(--theme--muted-foreground)" fw={700} tt="uppercase">
							Aufgabe
						</Text>
						<Text size="sm" fw={600}>
							{parentItemName || boardName} › {itemName}
						</Text>
					</Flex>

					<TimeEntryFormFields
						timeError={saveAttempted ? timeError : undefined}
						userSelector={{
							show: canManageOthers,
							node: (
								<Flex direction="column" gap={4}>
									<UserSelect users={users} value={targetUserId} onChange={setSelectedUserId} loading={loadingUsers} />
									{targetUserId && targetUserId !== userProfile?.id && (
										<Text size="xs" c="dimmed">
											Eintrag wird für {targetUserName} erstellt
										</Text>
									)}
								</Flex>
							),
						}}
						date={values.date}
						onDateChange={handlers.setDate}
						duration={values.duration}
						onDurationChange={handlers.handleDurationChange}
						startTime={values.startTime}
						onStartTimeChange={handlers.handleStartTimeChange}
						endTime={values.endTime}
						onEndTimeChange={handlers.handleEndTimeChange}
						comment={values.comment}
						onCommentChange={handlers.setComment}
						startLocked={anchor === "start"}
						endLocked={anchor === "end"}
						durationLocked={durationLocked}
						onStartLockToggle={handlers.toggleStartLock}
						onEndLockToggle={handlers.toggleEndLock}
						onDurationLockToggle={handlers.toggleDurationLock}
						onStartTimeNowClick={handlers.handleStartTimeNow}
						onEndTimeNowClick={handlers.handleEndTimeNow}
						roleSelector={{
							show: true,
							roles: roles,
							selectedRoleId: selectedRoleId,
							onRoleChange: setSelectedRoleId,
							loading: loadingRoles,
						}}
						quickAdjustments={{
							add: [
								{ label: "+15m", minutes: 15 },
								{ label: "+30m", minutes: 30 },
								{ label: "+1h", minutes: 60 },
								{ label: "+2h", minutes: 120 },
							],
							subtract: [
								{ label: "-15m", minutes: -15 },
								{ label: "-1h", minutes: -60 },
							],
							onAdjust: handlers.adjustDuration,
						}}
					/>

					<Group justify="flex-end" mt="md">
						<Button variant="outline" onClick={onClose}>
							Abbrechen
						</Button>
						<Button onClick={handleSave} loading={isSaving}>
							Speichern
						</Button>
					</Group>
				</Flex>
			</Modal>
			{confirmDialog}
		</>
	);
}
