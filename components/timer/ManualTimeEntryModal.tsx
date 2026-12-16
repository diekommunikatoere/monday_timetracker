// components/timer/ManualTimeEntryModal.tsx
"use client";

import { Button, Group, Flex, Text, Switch, Modal } from "@mantine/core";
import { useState, useEffect } from "react";

import { useEntryEditSession } from "@/components/shared/hooks/useEntryEditSession";
import { useRoles } from "@/components/shared/hooks/useRoles";
import { useTimeEntryCommands } from "@/components/shared/hooks/useTimeEntryCommands";
import { useTimeEntryForm } from "@/components/shared/hooks/useTimeEntryForm";
import TaskItemSelector, { TaskSelection } from "@/components/shared/TaskItemSelector";
import { type ManualEntryPrefill } from "@/components/shared/time-entries/duplicateEntry";
import { useSaveShortcut } from "@/components/shared/time-entries/SaveShortcut";
import { hasAssignment, saveBlockedReason, validateTimeWindow } from "@/components/shared/time-entries/timeEntryCommands";
import { TimeEntryFormFields } from "@/components/shared/time-entries/TimeEntryFormFields";
import { calculateDurationBetweenTimes, getCurrentTimeString, secondsToDuration } from "@/lib/utils";
import { useUserStore } from "@/stores/userStore";

/**
 * Props for {@link ManualTimeEntryModal}.
 *
 * @property show    - When `true`, the modal is rendered open; toggling to
 *                     `false` triggers the close transition.
 * @property onClose - Called when the user dismisses the modal (cancel button,
 *                     backdrop, or after a successful save).
 * @property prefill - Optional seed instead of the "now, zero duration" default: a
 *                     calendar slot click/drag-select passes date, start and end (see
 *                     `TimeEntriesCalendar`); "Duplizieren" also passes duration, comment,
 *                     task, role and draft switch (see `duplicatePrefill`). The form stays
 *                     end-locked, so later duration edits move the start.
 */
interface ManualTimeEntryModalProps {
	show: boolean;
	onClose: () => void;
	prefill?: ManualEntryPrefill;
}

/**
 * `ManualTimeEntryModal` — modal for entering a completed time entry by hand
 * (no running timer session required).
 *
 * Wraps the shared {@link TimeEntryFormFields} driven by {@link useTimeEntryForm},
 * with task and role pickers. **"Als Entwurf speichern"** makes both pickers
 * optional and saves a parked entry without monday column sync.
 *
 * The form is reset every time the modal opens (see the `useEffect` on `show`).
 * The manual-entry command handles validation and saving. The modal displays
 * inline errors and closes only after success.
 *
 * @param props.show    - Whether the modal is open.
 * @param props.onClose - Close handler invoked on dismiss / successful save.
 * @param props.prefill - Optional seed for the form, assignment and draft switch.
 * @returns A `Modal` containing the manual entry form and save/cancel actions.
 */

export function ManualTimeEntryModal({ show, onClose, prefill }: ManualTimeEntryModalProps) {
	const [selectedTask, setSelectedTask] = useState<TaskSelection | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// The time-window error shows only once the user tries to save (button or shortcut).
	const [saveAttempted, setSaveAttempted] = useState(false);
	const [asDraft, setAsDraft] = useState(false);
	const [selectedRoleId, setSelectedRoleId] = useState<string>("");

	const { values, anchor, durationLocked, handlers } = useTimeEntryForm({ initialAnchor: "end" });
	const timeError = validateTimeWindow(values);
	const { roles, isLoading: loadingRoles } = useRoles();

	const userProfile = useUserStore((state) => state.supabaseUser);
	const dirty = show && (values.duration !== "00:00" || values.comment !== "" || Boolean(selectedTask?.itemId) || Boolean(selectedRoleId));
	useEntryEditSession(null, show, dirty);

	// Reset form when modal opens: end-locked, seeded from `prefill` when provided,
	// otherwise the "now" / zero-duration default.
	useEffect(() => {
		if (show) {
			if (prefill) {
				const duration = prefill.duration ?? secondsToDuration(calculateDurationBetweenTimes(prefill.startTime, prefill.endTime));
				handlers.reset({ date: prefill.date, duration, startTime: prefill.startTime, endTime: prefill.endTime, comment: prefill.comment ?? "" }, "end", false);
			} else {
				const now = getCurrentTimeString();
				handlers.reset({ date: new Date(), duration: "00:00", startTime: now, endTime: now, comment: "" }, "end", false);
			}
			setSelectedTask(prefill?.taskSelection ?? null);
			setAsDraft(prefill?.asDraft ?? false);
			setSelectedRoleId(prefill?.roleId ?? "");
			setError(null);
			setSaveAttempted(false);
		}
	}, [show, prefill]); // eslint-disable-line react-hooks/exhaustive-deps

	const commands = useTimeEntryCommands();

	const handleSave = async () => {
		setSaveAttempted(true);
		if (timeError) return; // shown on its field
		if (!userProfile?.id) {
			setError("Bitte wähle eine Aufgabe und Rolle aus");
			return;
		}
		setIsSaving(true);
		setError(null);
		try {
			const result = await commands.createManual({ form: values, task: selectedTask, roleId: selectedRoleId || undefined, ownerId: userProfile.id, asDraft });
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
		blockedReason: saveBlockedReason({ form: values, task: selectedTask, roleId: selectedRoleId }, asDraft),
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

					<TimeEntryFormFields
						timeError={saveAttempted ? timeError : undefined}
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
						taskSelector={{
							show: true,
							node: <TaskItemSelector required={!asDraft} onSelectionChange={setSelectedTask} initialValues={prefill?.taskSelection ?? undefined} />,
						}}
						roleSelector={{
							show: true,
							roles,
							selectedRoleId,
							onRoleChange: setSelectedRoleId,
							loading: loadingRoles,
							required: !asDraft,
						}}
					/>

					<Flex justify="space-between" align="center" gap="sm" wrap="wrap" mt="md">
						<Switch label="Als Entwurf speichern" checked={asDraft} onChange={(event) => setAsDraft(event.currentTarget.checked)} />
						<Group justify="flex-end">
							<Button variant="outline" onClick={onClose}>
								Abbrechen
							</Button>
							<Button onClick={handleSave} disabled={(!asDraft && !hasAssignment(selectedTask, selectedRoleId)) || isSaving} loading={isSaving}>
								Speichern
							</Button>
						</Group>
					</Flex>
				</Flex>
			</Modal>
			{confirmDialog}
		</>
	);
}

export default ManualTimeEntryModal;
