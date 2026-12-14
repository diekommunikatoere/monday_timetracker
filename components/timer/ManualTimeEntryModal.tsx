// components/timer/ManualTimeEntryModal.tsx
"use client";

import { Button, Group, Flex, Text, Switch, Modal } from "@mantine/core";
import { useState, useEffect } from "react";

import { useEntryEditSession } from "@/components/shared/hooks/useEntryEditSession";
import { useRoles } from "@/components/shared/hooks/useRoles";
import { useTimeEntryCommands } from "@/components/shared/hooks/useTimeEntryCommands";
import { useTimeEntryForm } from "@/components/shared/hooks/useTimeEntryForm";
import TaskItemSelector, { TaskSelection } from "@/components/shared/TaskItemSelector";
import { hasAssignment } from "@/components/shared/time-entries/timeEntryCommands";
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
 * @property initialRange - Optional pre-fill from a calendar slot click/drag-select
 *                     (see `TimeEntriesCalendar`). When set, the form opens seeded
 *                     with this date/time range instead of the "now, zero duration"
 *                     default; end-locked so subsequent duration edits move the start.
 */
interface ManualTimeEntryModalProps {
	show: boolean;
	onClose: () => void;
	initialRange?: { date: Date; startTime: string; endTime: string };
}

/**
 * `ManualTimeEntryModal` — modal for entering a completed time entry by hand
 * (no running timer session required).
 *
 * Wraps the shared {@link TimeEntryFormFields} driven by {@link useTimeEntryForm},
 * and adds a `TaskItemSelector` (sub-items only) so the user picks a monday.com
 * task to attach the entry to. On save it POSTs to `/api/time-entries/manual`
 * with the monday `rawContext` (falling back to `monday.get("context")`) in the
 * `monday-context` header and the `sessionToken` as a Bearer token.
 *
 * **"Als Entwurf speichern" toggle:** switches the modal into draft mode, which
 * hides the `TaskItemSelector` (board/task) and relaxes validation to only
 * require a duration — no board/task, and role stays optional. Role is always
 * rendered as a standalone `RoleSelector` (via {@link useRoles}), independent of
 * the toggle. The request is sent with `asDraft: true`, which the API inserts as
 * a `parked` row (skipping the monday column sync).
 *

 * **Units:** the on-screen `duration` is an `"HH:MM"` string; it is converted to
 * **seconds** via {@link durationToSeconds} before being sent as `duration`.
 * `startTime`/`endTime` are combined with the date via {@link combineDateAndTime}
 * into ISO timestamps. The `date` is sent as a full ISO string.
 *
 * The form is reset every time the modal opens (see the `useEffect` on `show`).
 * Errors from a missing task, a zero duration, or a failed API call are surfaced
 * inline in red text. After a successful save it shows a toast, refetches the
 * user's time entries through `useTimeEntriesStore`, and calls `onClose`.
 *
 * @param props.show    - Whether the modal is open.
 * @param props.onClose - Close handler invoked on dismiss / successful save.
 * @returns A `Modal` containing the manual entry form and save/cancel actions.
 */

export function ManualTimeEntryModal({ show, onClose, initialRange }: ManualTimeEntryModalProps) {
	const [selectedTask, setSelectedTask] = useState<TaskSelection | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [asDraft, setAsDraft] = useState(false);
	const [selectedRoleId, setSelectedRoleId] = useState<string>("");

	const { values, anchor, durationLocked, handlers } = useTimeEntryForm({ initialAnchor: "end" });
	const { roles, isLoading: loadingRoles } = useRoles();

	const userProfile = useUserStore((state) => state.supabaseUser);
	const dirty = show && (values.duration !== "00:00" || values.comment !== "" || Boolean(selectedTask?.itemId) || Boolean(selectedRoleId));
	useEntryEditSession(null, show, dirty);

	// Reset form when modal opens: end-locked, seeded from a calendar slot selection
	// when provided, otherwise the "now" / zero-duration default.
	useEffect(() => {
		if (show) {
			if (initialRange) {
				const durationSeconds = calculateDurationBetweenTimes(initialRange.startTime, initialRange.endTime);
				handlers.reset({ date: initialRange.date, duration: secondsToDuration(durationSeconds), startTime: initialRange.startTime, endTime: initialRange.endTime, comment: "" }, "end", false);
			} else {
				const now = getCurrentTimeString();
				handlers.reset({ date: new Date(), duration: "00:00", startTime: now, endTime: now, comment: "" }, "end", false);
			}
			setSelectedTask(null);
			setAsDraft(false);
			setSelectedRoleId("");
			setError(null);
		}
	}, [show, initialRange]); // eslint-disable-line react-hooks/exhaustive-deps

	const commands = useTimeEntryCommands();

	const handleSave = async () => {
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

	return (
		<Modal opened={show} onClose={onClose} size={"lg"} title="Zeit eintragen">
			<Flex direction="column" gap="md">
				{error && <Text c="red">{error}</Text>}

				<TimeEntryFormFields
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
					taskSelector={
						asDraft
							? undefined
							: {
									show: true,
									node: <TaskItemSelector onSelectionChange={setSelectedTask} />,
								}
					}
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
	);
}

export default ManualTimeEntryModal;
