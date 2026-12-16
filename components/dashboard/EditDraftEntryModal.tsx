// components/dashboard/EditDraftEntryModal.tsx
"use client";

import { Alert, Button, Flex, Text, Group, Modal } from "@mantine/core";
import { useState, useEffect, useMemo } from "react";

import { Icon } from "@/components";
import { useTimeEntryCommands } from "@/components/shared/hooks/useTimeEntryCommands";
import { TimeEntry } from "@/types/time-entry";

import { useEntryEditSession } from "../shared/hooks/useEntryEditSession";
import { useRoles } from "../shared/hooks/useRoles";
import { useTimeEntryForm } from "../shared/hooks/useTimeEntryForm";
import { useSaveShortcut } from "../shared/time-entries/SaveShortcut";
import { entryFormValues, saveBlockedReason, validateTimeWindow } from "../shared/time-entries/timeEntryCommands";
import { TimeEntryFormFields } from "../shared/time-entries/TimeEntryFormFields";

import "@mantine/dates/styles.css";

/**
 * Props for {@link EditDraftEntryModal}.
 *
 * @property show     - Controls {@link Modal} visibility.
 * @property onClose  - Closes the modal (cancel / after a successful save).
 * @property entry    - The existing **parked** (`timer_state === "parked"`) {@link TimeEntry} to edit; its fields seed the form when the modal opens.
 */
interface EditDraftEntryModalProps {
	show: boolean;
	onClose: () => void;
	entry: TimeEntry;
}

/**
 * Reduced edit modal for a **parked** (`timer_state === "parked"`) time entry
 * — time fields + comment + an optional role only.
 *
 * Only valid for `parked` entries, not `paused`/`running` ones: a parked
 * timer's segments are already closed and its `duration`/`start_time`/
 * `end_time` snapshotted (by `timer_park`), so a plain field PATCH is stable.
 * A `paused` entry is still live — its `duration`/`end_time` stay `NULL`
 * until `timer_park`/`timer_finalize` recomputes them from segments — so
 * editing those columns directly would seed garbage and be silently
 * overwritten on the next timer transition; {@link TimeEntryRowMenu} does not
 * offer "Bearbeiten" for `paused` rows for this reason.
 *
 * A parked draft has no board/item yet, so unlike {@link EditTimeEntryModal}
 * this form omits the task selector entirely — a user who wants to assign a
 * task finalizes the draft via "Speichern" ({@link SaveTimerModal}) instead.
 * A draft **can** already carry a role (set at creation time or while saving
 * a timer as a draft), so a standalone `RoleSelector` is rendered, optional,
 * seeded from `entry.role_id`. Edits here are a plain field PATCH that never
 * touches `entry.timer_state`, so the entry stays parked.
 *
 * Seeding and save/conflict handling mirror {@link EditTimeEntryModal}: on
 * open it splits `start_time`/`end_time` (ISO 8601) into a date + `HH:MM`
 * strings and converts `duration` (seconds) via `secondsToDuration`. The update
 * command leaves the board and task unchanged and allows an empty role.
 *
 * @param props - Component props.
 * @returns A {@link Modal} titled "Entwurf bearbeiten" with the reduced form and update/cancel buttons.
 */
export default function EditDraftEntryModal({ show, onClose, entry }: EditDraftEntryModalProps) {
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// The time-window error shows only once the user tries to save (button or shortcut).
	const [saveAttempted, setSaveAttempted] = useState(false);
	const [selectedRoleId, setSelectedRoleId] = useState<string>("");

	const { values, anchor, durationLocked, handlers } = useTimeEntryForm({ initialAnchor: "none" });
	// A legacy overnight entry stays valid while its date and times are unchanged.
	const timeError = validateTimeWindow(values, entryFormValues(entry));
	const { roles, isLoading: loadingRoles } = useRoles();

	// Initialize form with entry data
	useEffect(() => {
		if (show && entry) {
			handlers.reset(entryFormValues(entry), "none", false);
			setSelectedRoleId(entry.role_id || "");
			setError(null);
			setSaveAttempted(false);
		}
	}, [show, entry?.id]); // Only re-run when modal opens or entry ID changes

	const dirty = useMemo(() => {
		if (!show || !entry) return false;
		const initial = entryFormValues(entry);

		return values.date.toDateString() !== initial.date.toDateString() || values.startTime !== initial.startTime || values.endTime !== initial.endTime || values.duration !== initial.duration || values.comment !== initial.comment || selectedRoleId !== (entry.role_id || "");
	}, [show, entry, values, selectedRoleId]);

	const { takenOverBy, connectionLost } = useEntryEditSession(entry?.id, show, dirty);
	const isReadOnly = Boolean(takenOverBy);

	const commands = useTimeEntryCommands();

	const handleSave = async () => {
		if (isReadOnly) return;
		setSaveAttempted(true);
		if (timeError) return; // shown on its field
		setIsSaving(true);
		setError(null);
		try {
			const result = await commands.update(entry, { form: values, roleId: selectedRoleId || null });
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
		blockedReason: saveBlockedReason({ form: values, roleId: selectedRoleId }, true, entryFormValues(entry)),
		onBlocked: (reason) => {
			setSaveAttempted(true);
			if (!timeError) setError(reason);
		},
		disabled: isReadOnly || isSaving,
	});

	return (
		<>
			<Modal opened={show} onClose={onClose} closeOnEscape={!confirming} size={"lg"} title="Entwurf bearbeiten" {...shortcutProps}>
				<Flex direction="column" gap="md">
					{takenOverBy && (
						<Alert color="red" icon={<Icon name="lock" size={18} />}>
							{takenOverBy} hat die Bearbeitung übernommen. Deine nicht gespeicherten Änderungen wurden nicht gespeichert.
						</Alert>
					)}
					{!takenOverBy && connectionLost && (
						<Alert color="yellow" icon={<Icon name="wifi_off" size={18} />}>
							Verbindung unterbrochen. Andere sehen gerade nicht, dass du diesen Eintrag bearbeitest.
						</Alert>
					)}
					{error && <Text c="red">{error}</Text>}

					<TimeEntryFormFields
						timeError={saveAttempted ? timeError : undefined}
						readOnly={isReadOnly}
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
						roleSelector={{
							show: true,
							roles,
							selectedRoleId,
							onRoleChange: setSelectedRoleId,
							loading: loadingRoles,
						}}
					/>

					<Group justify="flex-end" mt="md">
						{isReadOnly ? (
							<Button variant="outline" onClick={onClose}>
								Schließen
							</Button>
						) : (
							<>
								<Button variant="outline" onClick={onClose}>
									Abbrechen
								</Button>
								<Button onClick={handleSave} disabled={isSaving} loading={isSaving}>
									Aktualisieren
								</Button>
							</>
						)}
					</Group>
				</Flex>
			</Modal>
			{confirmDialog}
		</>
	);
}
