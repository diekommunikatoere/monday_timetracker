// components/dashboard/SaveTimerModal.tsx
"use client";

import { Alert, Button, Flex, Text, Group, Switch, Modal } from "@mantine/core";
import { useState, useEffect, useMemo } from "react";

import { Icon } from "@/components";
import { useTimeEntryCommands } from "@/components/shared/hooks/useTimeEntryCommands";
import TaskItemSelector, { TaskSelection } from "@/components/shared/TaskItemSelector";
import { useSaveShortcut } from "@/components/shared/time-entries/SaveShortcut";
import { hasAssignment, saveBlockedReason, validateTimeWindow } from "@/components/shared/time-entries/timeEntryCommands";
import { startDayOf } from "@/lib/time/calculations";
import { ceilToMinute, durationToSeconds, secondsToDuration, getCurrentTimeString, subtractSecondsFromTimeString } from "@/lib/utils";
import { useTimerStore } from "@/stores/timerStore";
import { useUserStore } from "@/stores/userStore";

import { useEntryEditSession } from "../shared/hooks/useEntryEditSession";
import { useRoles } from "../shared/hooks/useRoles";
import { useTimeEntryForm } from "../shared/hooks/useTimeEntryForm";
import { TimeEntryFormFields } from "../shared/time-entries/TimeEntryFormFields";

import "@mantine/dates/styles.css";

/**
 * Optional seed data for {@link SaveTimerModal} when reopening a saved draft.
 *
 * When omitted the modal reads live state from `useTimerStore` instead.
 *
 * @property entryId       - Entry id to finalize (falls back to the live timer's `entryId`).
 * @property taskSelection - Pre-selected board/item ({@link TaskSelection}).
 * @property roleId        - Pre-selected billing-role id (Supabase `role.id`).
 * @property roleName      - Pre-selected billing-role display name.
 * @property comment       - Pre-filled comment.
 * @property date          - Entry date.
 * @property duration      - `HH:MM` duration string.
 * @property startTime     - `HH:MM` start-of-day time string.
 * @property endTime       - `HH:MM` end-of-day time string.
 */
interface SaveTimerModalProps {
	show: boolean;
	onClose: () => void;
	initialData?: {
		entryId?: string;
		taskSelection?: TaskSelection;
		roleId?: string;
		roleName?: string;
		comment?: string;
		date?: Date;
		duration?: string;
		startTime?: string;
		endTime?: string;
	};
}

/**
 * Modal that finalizes a running timer (or a saved draft) into a persisted time
 * entry.
 *
 * Time/duration/lock state is driven by the shared {@link useTimeEntryForm} hook
 * and rendered via {@link TimeEntryFormFields} (start/end/duration locks, "now"
 * buttons, quick-adjust). The comment is **not** taken from the hook: it stays
 * special so the live-timer path stays bound to `useTimerStore.comment` while the
 * reopened-draft path uses local state.
 *
 * **Two modes (set on open via `handlers.reset`):**
 * - With `initialData` (reopening a draft from the entries table): if the draft
 *   has stored start/end times they are shown free (`anchor = "none"`) so the
 *   historical window is preserved; without stored times it opens end-locked at
 *   "now".
 * - Without `initialData` (live timer): the duration is snapshotted once from
 *   the paused timer's elapsed milliseconds (`useTimerStore.elapsedTime`, to
 *   seconds and rounded), the end defaults to "now" (`anchor = "end"`), and after
 *   a successful finalize it calls `resetTimer()` to clear the live timer's local
 *   state.
 *
 * Both modes finalize through `POST /api/timer/finalize` (the atomic
 * `timer_finalize` RPC) — it closes the open segment and flips `timer_state` to
 * `finalized` in one transaction, so there is no separate soft-reset call.
 *
 * **"Als Entwurf speichern"** keeps the task and role pickers visible but optional.
 * The save command keeps the entry parked and skips monday column sync in this mode.
 * The modal displays inline command errors and closes only after a successful save.
 *
 * @param props - Component props.
 * @returns A {@link Modal} titled "Zeiteintrag speichern" with the shared time-entry form, a {@link TaskItemSelector}, and save/cancel buttons.
 */
export default function SaveTimerModal({ show, onClose, initialData }: SaveTimerModalProps) {
	const [taskChange, setTaskChange] = useState<TaskSelection>();
	const selectedTask = taskChange ?? initialData?.taskSelection;
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// The time-window error shows only once the user tries to save (button or shortcut).
	const [saveAttempted, setSaveAttempted] = useState(false);
	const [asDraft, setAsDraft] = useState(false);
	const [selectedRoleId, setSelectedRoleId] = useState<string>("");

	// Local comment state - used when modal is opened with initialData
	const [localComment, setLocalComment] = useState<string>("");

	const { values, anchor, durationLocked, handlers } = useTimeEntryForm({ initialAnchor: "end" });
	// A live timer that ran past midnight opens with the midnight error; the user must adjust it.
	const timeError = validateTimeWindow(values);
	const { roles, isLoading: loadingRoles } = useRoles();

	// Store selectors
	const userProfile = useUserStore((state) => state.supabaseUser);

	// Timer store — a live timer is a non-finalized time_entry, tracked by entryId.
	const globalComment = useTimerStore((state) => state.comment);
	const entryId = useTimerStore((state) => state.entryId);

	// Store actions
	const { setComment: setGlobalComment, reset: resetTimer } = useTimerStore.getState();

	// Use local comment when initialData is provided, otherwise use global comment (with its auto-save)
	const comment = initialData ? localComment : globalComment;
	const setComment = initialData ? setLocalComment : setGlobalComment;

	const dirty = useMemo(() => {
		if (!show) return false;
		if (initialData) {
			return (
				localComment !== (initialData.comment || "") ||
				values.duration !== (initialData.duration || "00:00") ||
				(initialData.startTime ? values.startTime !== initialData.startTime : false) ||
				(initialData.endTime ? values.endTime !== initialData.endTime : false) ||
				(selectedTask?.boardId || "") !== (initialData.taskSelection?.boardId || "") ||
				(selectedTask?.itemId || "") !== (initialData.taskSelection?.itemId || "") ||
				selectedRoleId !== (initialData.roleId || "")
			);
		}
		return Boolean(selectedTask?.itemId || selectedRoleId);
	}, [show, initialData, localComment, values.duration, values.startTime, values.endTime, selectedTask, selectedRoleId]);

	const { takenOverBy, connectionLost } = useEntryEditSession(initialData?.entryId ?? null, show, dirty);
	const isReadOnly = Boolean(takenOverBy);

	// Initialize the form when the modal opens (live timer vs reopened draft).
	useEffect(() => {
		if (!show) return;
		setError(null);
		setSaveAttempted(false);
		setAsDraft(false);
		setTaskChange(undefined);

		if (initialData) {
			setSelectedRoleId(initialData.roleId || "");
			setLocalComment(initialData.comment || "");
			const date = initialData.date || new Date();
			const draftComment = initialData.comment || "";

			if (initialData.startTime && initialData.endTime) {
				// Reopened draft with stored times: preserve them, open free (no anchor, no tick).
				handlers.reset({ date, duration: initialData.duration || "00:00", startTime: initialData.startTime, endTime: initialData.endTime, comment: draftComment }, "none", false);
			} else {
				// Reopened draft without stored times: end at "now", end-locked.
				const now = getCurrentTimeString();
				const durationStr = initialData.duration || "00:00";
				const start = subtractSecondsFromTimeString(now, durationToSeconds(durationStr));
				handlers.reset({ date: startDayOf(new Date(), start, now), duration: durationStr, startTime: start, endTime: now, comment: draftComment }, "end", false);
			}
		} else {
			// Live timer: snapshot the (paused) elapsed time, end at "now", end-locked.
			setSelectedRoleId("");
			setLocalComment("");
			const ceiled = ceilToMinute(Math.floor(useTimerStore.getState().elapsedTime / 1000));
			const now = getCurrentTimeString();
			const start = subtractSecondsFromTimeString(now, ceiled);
			handlers.reset({ date: startDayOf(new Date(), start, now), duration: secondsToDuration(ceiled), startTime: start, endTime: now, comment: "" }, "end", false);
		}
	}, [show, initialData]); // eslint-disable-line react-hooks/exhaustive-deps

	const commands = useTimeEntryCommands();

	const handleSave = async () => {
		const activeEntryId = initialData?.entryId || entryId;
		if (isReadOnly) return;
		setSaveAttempted(true);
		if (timeError) return; // shown on its field
		if (!activeEntryId || !userProfile?.id) {
			setError("Bitte wähle eine Aufgabe und Rolle aus");
			return;
		}
		setIsSaving(true);
		setError(null);
		try {
			const result = await commands.saveTimer({
				entryId: activeEntryId,
				form: { ...values, comment },
				task: asDraft ? taskChange : selectedTask,
				roleId: selectedRoleId || null,
				asDraft,
			});
			if (result.ok === true) {
				if (!initialData) resetTimer();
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
		disabled: isReadOnly || isSaving,
	});

	return (
		<>
			<Modal opened={show} onClose={onClose} closeOnEscape={!confirming} size={"lg"} title="Zeiteintrag speichern" {...shortcutProps}>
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
					{error && <Text c="dki-error">{error}</Text>}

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
						comment={comment}
						onCommentChange={setComment}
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
							node: <TaskItemSelector disabled={isReadOnly} required={!asDraft} onSelectionChange={setTaskChange} initialValues={selectedTask} />,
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

					{isReadOnly ? (
						<Group justify="flex-end" mt="md">
							<Button variant="outline" onClick={onClose}>
								Schließen
							</Button>
						</Group>
					) : (
						<Flex justify="space-between" align="center" gap="sm" wrap="wrap" mt="md">
							<Switch label="Als Entwurf speichern" checked={asDraft} onChange={(event) => setAsDraft(event.currentTarget.checked)} />
							<Group justify="flex-end">
								<Button variant="outline" onClick={onClose}>
									Abbrechen
								</Button>
								<Button onClick={handleSave} disabled={(!asDraft && !hasAssignment(selectedTask, selectedRoleId)) || isSaving} loading={isSaving}>
									{isSaving ? "Speichern..." : "Speichern"}
								</Button>
							</Group>
						</Flex>
					)}
				</Flex>
			</Modal>
			{confirmDialog}
		</>
	);
}
