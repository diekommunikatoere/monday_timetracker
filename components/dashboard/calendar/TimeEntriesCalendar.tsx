// components/dashboard/calendar/TimeEntriesCalendar.tsx
"use client";

import { Divider, HoverCard, Text, UnstyledButton, Tooltip } from "@mantine/core";
import { DayViewProps, Schedule, ScheduleEventData, ScheduleLabelsOverride, ScheduleViewLevel } from "@mantine/schedule";
import { useCallback, useMemo, useState } from "react";

import { ErrorState, Icon, LoadingState } from "@/components";
import { useTimeEntryActions } from "@/components/shared/hooks/useTimeEntryActions";
import { useTimeEntryCommands } from "@/components/shared/hooks/useTimeEntryCommands";
import { EntryEditLockIcon } from "@/components/shared/time-entries/EditLockMenuItem";
import { rescheduleError } from "@/components/shared/time-entries/timeEntryCommands";
import { ManualTimeEntryModal } from "@/components/timer/ManualTimeEntryModal";
import { endOfDay, endOfISOWeek, formatDuration, formatTime, formatTimeString, startOfDay, startOfISOWeek } from "@/lib/utils";
import { useEditPresenceStore } from "@/stores/editPresenceStore";
import { useTimeEntriesStore } from "@/stores/timeEntriesStore";
import { TimeEntry } from "@/types/time-entry";

import { entryToScheduleEvent, filterEntriesForVisibleRange, getEntryFromEvent, rangeDurationSeconds, scheduleStringToIso } from "./calendar-utils";
import { CalendarEventContextMenu } from "./CalendarEventContextMenu";

import "dayjs/locale/de";

import styles from "@/components/styles/dashboard/calendar/TimeEntriesCalendar.module.css";

const GERMAN_LABELS: ScheduleLabelsOverride = {
	day: "Tag",
	week: "Woche",
	today: "Heute",
	next: "Weiter",
	previous: "Zurück",
	more: "Mehr",
	allDay: "Ganztägig",
	weekday: "Wochentag",
	timeSlot: "Zeitfenster",
	viewSelectLabel: "Ansicht wählen",
	noEvents: "Keine Zeiteinträge",
	moreLabel: (count) => `+${count} weitere`,
	switchToDayView: "Zur Tagesansicht wechseln",
	switchToWeekView: "Zur Wochenansicht wechseln",
};

/**
 * Week/day calendar of the current user's own time entries, backed by
 * `@mantine/schedule`.
 *
 * Renders `finalized`/`parked` entries from `useTimeEntriesStore().allEntries`
 * (the user's entire history — `running`/`paused` entries can't be placed on a
 * grid and are excluded, see {@link filterEntriesForVisibleRange}) as draggable,
 * resizable events. Click opens the same edit modals as the dashboard table
 * ({@link EditTimeEntryModal} / {@link EditDraftEntryModal}); right-click opens
 * {@link CalendarEventContextMenu}; dragging on an empty slot opens
 * {@link ManualTimeEntryModal} pre-filled with the selected range.
 *
 * Drag/resize is optimistic: the moved event's `start_time`/`end_time`/`duration`
 * are patched into the store immediately (the `Schedule` is controlled by
 * `events`, so without this the drag would visually snap back), then
 * `PATCH /api/time-entries/:id` is sent; any outcome (success, 409, other
 * failure) is followed by a `refetch()` so the store is the source of truth
 * rather than manually undoing the optimistic patch.
 *
 * @returns The `Schedule` (or a loading/error state), the event modals, the
 *          delete-confirmation dialog, and the context menu.
 */
export function TimeEntriesCalendar() {
	const { allEntries, loading, error, setTimeEntries } = useTimeEntriesStore();
	const locksByEntryId = useEditPresenceStore((state) => state.locksByEntryId);
	const { edit, assign, duplicate, remove, dialogs } = useTimeEntryActions();
	const commands = useTimeEntryCommands();

	const [date, setDate] = useState<Date>(new Date());
	const [view, setView] = useState<ScheduleViewLevel>("week");
	const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
	const [contextMenu, setContextMenu] = useState<{ x: number; y: number; entry: TimeEntry } | null>(null);

	const [showManualEntryModal, setShowManualEntryModal] = useState(false);
	const [manualEntryInitialRange, setManualEntryInitialRange] = useState<{ date: Date; startTime: string; endTime: string } | null>(null);

	const events = useMemo(() => {
		const rangeStart = view === "week" ? startOfISOWeek(date) : startOfDay(date);
		const rangeEnd = view === "week" ? endOfISOWeek(date) : endOfDay(date);
		return filterEntriesForVisibleRange(allEntries, rangeStart, rangeEnd).map(entryToScheduleEvent);
	}, [allEntries, date, view]);

	const handleEventClick = useCallback(
		(event: ScheduleEventData, e: React.MouseEvent<HTMLButtonElement>) => {
			const entry = getEntryFromEvent(event);
			const lockState = useEditPresenceStore.getState().getEntryLock(entry.id).state;
			if (lockState !== "free") {
				setContextMenu({ x: e.clientX, y: e.clientY, entry });
				return;
			}
			edit(entry);
		},
		[edit],
	);

	const handleMove = useCallback(
		async ({ eventId, newStart, newEnd, event }: { eventId: string | number; newStart: string; newEnd: string; event: ScheduleEventData }) => {
			const entry = getEntryFromEvent(event);
			const newStartIso = scheduleStringToIso(newStart);
			const newEndIso = scheduleStringToIso(newEnd);

			if (Number.isNaN(new Date(newStartIso).getTime()) || Number.isNaN(new Date(newEndIso).getTime())) return;
			if (rescheduleError(new Date(newStartIso), new Date(newEndIso))) {
				// The command toasts the reason and sends nothing; skip the optimistic move.
				await commands.reschedule(entry, new Date(newStartIso), new Date(newEndIso));
				return;
			}

			const newDuration = rangeDurationSeconds(newStartIso, newEndIso);

			setSavingIds((prev) => new Set(prev).add(String(eventId)));
			setTimeEntries(allEntries.map((e) => (e.id === entry.id ? { ...e, start_time: newStartIso, end_time: newEndIso, duration: newDuration } : e)));

			try {
				await commands.reschedule(entry, new Date(newStartIso), new Date(newEndIso));
			} finally {
				setSavingIds((prev) => {
					const next = new Set(prev);
					next.delete(String(eventId));
					return next;
				});
			}
		},
		[allEntries, setTimeEntries, commands],
	);

	const handleSlotClick = useCallback(({ slotStart, slotEnd }: { slotStart: string; slotEnd: string; nativeEvent: React.MouseEvent<HTMLButtonElement> }) => {
		const start = new Date(scheduleStringToIso(slotStart));
		const end = new Date(scheduleStringToIso(slotEnd));
		setManualEntryInitialRange({ date: start, startTime: formatTimeString(start), endTime: formatTimeString(end) });
		setShowManualEntryModal(true);
	}, []);

	const handleSlotDrag = useCallback((rangeStart: string, rangeEnd: string) => {
		const start = new Date(scheduleStringToIso(rangeStart));
		const end = new Date(scheduleStringToIso(rangeEnd));
		setManualEntryInitialRange({ date: start, startTime: formatTimeString(start), endTime: formatTimeString(end) });
		setShowManualEntryModal(true);
	}, []);

	// Customizes only the inner event body (becomes the children of Mantine's own
	// `eventInner` box), so the resize-handle elements and `--event-bg` wiring
	// `renderEvent` would otherwise discard stay intact.
	const renderEventBody: NonNullable<DayViewProps["renderEventBody"]> = useCallback((event) => {
		const entry = getEntryFromEvent(event);
		return (
			<div className={styles.eventBody}>
				<div className={styles.eventNameContainer}>
					<Text className={styles.eventTaskName} fw={600} truncate data-timer-state={entry.timer_state}>
						{entry.task_name}
					</Text>
					<Text className={styles.eventParentItemName} truncate>
						{entry.parent_item_name}
					</Text>
				</div>
				<EntryEditLockIcon entryId={entry.id} size={12} />
			</div>
		);
	}, []);

	// Decorates the default event button (via `props`) with the context menu and
	// state attribute; renders `props.children` untouched so Mantine's resize
	// handles and `eventInner` (see renderEventBody above) still mount.
	const renderEvent: NonNullable<DayViewProps["renderEvent"]> = useCallback((event, props) => {
		const entry = getEntryFromEvent(event);
		return (
			<HoverCard width={200} withArrow openDelay={100} closeDelay={200}>
				<HoverCard.Target>
					<UnstyledButton
						{...props}
						className={`${props.className} ${styles.event}`}
						data-timer-state={entry.timer_state}
						onContextMenu={(e: React.MouseEvent<HTMLButtonElement>) => {
							e.preventDefault();
							setContextMenu({ x: e.clientX, y: e.clientY, entry });
						}}
					>
						{props.children}
					</UnstyledButton>
				</HoverCard.Target>
				<HoverCard.Dropdown className={styles.cardDropdown}>
					<div className={styles.cardInnerContainer}>
						{/* Event name container */}
						<div className={styles.cardNameContainer}>
							{/* Task name */}
							<Text className={styles.cardTaskName} size="xs">
								{entry.task_name}
							</Text>
							{/* Job name  */}
							<Text className={styles.cardParentItemName} size="xs">
								{entry.parent_item_name}
							</Text>
						</div>
						<Divider my={8} />
						{/* Additional info container */}
						<div className={styles.cardInfoContainer}>
							{/* Board */}
							<Text className={styles.boardName} size="xs">
								<Icon name="dock_to_right" size={14} />
								{entry.board_name}
							</Text>
							{/* Role */}
							<Text className={styles.roleName} size="xs">
								<Icon name="assignment_ind" size={14} />
								{entry.role_name}
							</Text>
							{entry.comment && (
								<Text className={styles.comment} size="xs">
									<Icon name="comment" size={14} />
									{entry.comment}
								</Text>
							)}
							{/* Duration */}
							<Text className={styles.duration} size="xs">
								<Icon name="access_time" size={14} />
								{formatDuration(entry.duration)}
							</Text>
							{/* Start and endtime */}
							<Text className={styles.startEndTime} size="xs">
								<Icon name="access_time" size={14} />
								{formatTimeString(new Date(entry.start_time))} - {formatTimeString(new Date(entry.end_time))}
							</Text>
						</div>
					</div>
				</HoverCard.Dropdown>
			</HoverCard>
		);
	}, []);

	const canInteractWithEvent = useCallback(
		(event: ScheduleEventData) => {
			const id = String(event.id);
			if (savingIds.has(id)) return false;
			const lock = locksByEntryId[id];
			return !lock || lock.state === "free";
		},
		[savingIds, locksByEntryId],
	);

	if (loading) {
		return <LoadingState />;
	}

	if (error) {
		return <ErrorState message={error} />;
	}

	return (
		<>
			<div className={styles.calendarContainer}>
				<Schedule
					view={view}
					onViewChange={setView}
					date={date}
					onDateChange={(d) => setDate(new Date(d))}
					events={events}
					locale="de"
					labels={GERMAN_LABELS}
					withEventsDragAndDrop
					withEventResize
					withDragSlotSelect
					canDragEvent={canInteractWithEvent}
					canResizeEvent={canInteractWithEvent}
					onEventDrop={handleMove}
					onEventResize={handleMove}
					onEventClick={handleEventClick}
					onTimeSlotClick={handleSlotClick}
					onSlotDragEnd={handleSlotDrag}
					className={styles.schedule}
					renderEventBody={renderEventBody}
					dayViewProps={{
						className: styles.dayView,
						classNames: { dayViewScrollArea: styles.viewScrollArea, header: styles.viewHeader },
						intervalMinutes: 15,
						startScrollTime: "07:00:00",
						withAllDaySlot: false,
						viewSelectProps: { views: ["week", "day"] },
						renderEvent,
					}}
					weekViewProps={{
						className: styles.weekView,
						classNames: { weekViewScrollArea: styles.viewScrollArea, header: styles.viewHeader, weekViewHeader: styles.weekViewHeader, weekViewSlotLabels: styles.weekViewSlotLabels },
						intervalMinutes: 15,
						startScrollTime: "07:00:00",
						withAllDaySlots: false,
						viewSelectProps: { views: ["week", "day"] },
						renderEvent,
					}}
				/>
			</div>

			<CalendarEventContextMenu entry={contextMenu?.entry ?? null} position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : null} onClose={() => setContextMenu(null)} onEdit={edit} onSaveDraft={assign} onDuplicate={duplicate} onDelete={remove} />

			{dialogs}
			<ManualTimeEntryModal show={showManualEntryModal} onClose={() => setShowManualEntryModal(false)} prefill={manualEntryInitialRange ?? undefined} />
		</>
	);
}

export default TimeEntriesCalendar;
