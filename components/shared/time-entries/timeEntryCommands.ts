import { ApiError, errorMessage } from "@/lib/api-client/client";
import { isFinalized } from "@/lib/time-entry-state";
import { durationToSeconds, formatTimeString, secondsToDuration } from "@/lib/time/calculations";
import { combineDateAndTime } from "@/lib/time/formatting";

import type { TimeEntryFormValues } from "../hooks/useTimeEntryForm";
import type { TaskSelection } from "../TaskItemSelector";
import type { ToastAction, ToastType } from "@/components/providers/ToastProvider";
import type { ApiClient } from "@/lib/api-client/client";
import type { TimeEntry } from "@/types/time-entry";

export type CommandResult = { ok: true } | { ok: false; error: string };

type FormInput = { form: TimeEntryFormValues; task?: TaskSelection | null; roleId?: string | null };
type SaveInput = FormInput & { asDraft: boolean };
type Notify = (message: string, type: ToastType, duration: number, action?: ToastAction) => void;

const NO_SESSION = "Keine Sitzung";
const NO_PERMISSION = "Keine Berechtigung";
const UPDATE_ERROR = "Fehler beim Aktualisieren";
const DELETE_ERROR = "Fehler beim Löschen";

export function hasAssignment(task?: TaskSelection | null, roleId?: string | null): boolean {
	return Boolean(task?.boardId && task.itemId && roleId);
}

function failure(error: string): CommandResult {
	return { ok: false, error };
}

const MIDNIGHT_ERROR = "Ein Zeiteintrag darf nicht über Mitternacht gehen.";
const END_BEFORE_START_ERROR = "Die Endzeit muss nach der Startzeit liegen.";
const NO_DURATION_ERROR = "Bitte gib eine Dauer an";
const DAY_MINUTES = 24 * 60;

export type TimeWindowError = { field: "endTime" | "duration"; message: string };

/** Form values of a stored entry: its local start day, `HH:MM` start/end, and duration. */
export function entryFormValues(entry: TimeEntry): TimeEntryFormValues {
	const start = new Date(entry.start_time);
	return {
		date: start,
		startTime: formatTimeString(start),
		endTime: formatTimeString(new Date(entry.end_time)),
		duration: secondsToDuration(entry.duration),
		comment: entry.comment || "",
	};
}

function sameWindow(a: TimeEntryFormValues, b: TimeEntryFormValues): boolean {
	return a.date.toDateString() === b.date.toDateString() && a.startTime === b.startTime && a.endTime === b.endTime && a.duration === b.duration;
}

/**
 * Checks that a form's window starts and ends on its "Datum": the end must be after the
 * start and no later than the start day's midnight (an entry may not end at 24:00 either).
 * The server has no local timezone, so this same-day rule lives only in the client.
 *
 * @param form     - The form values; `startTime` + `duration` give the end timestamp.
 * @param original - The stored entry's values when editing. A legacy overnight entry passes
 *                   while its date, times, and duration are unchanged.
 * @returns The field to flag and the German message, or `undefined` when the window is valid.
 */
export function validateTimeWindow(form: TimeEntryFormValues, original?: TimeEntryFormValues): TimeWindowError | undefined {
	if (original && sameWindow(form, original)) return undefined;
	const start = durationToSeconds(form.startTime) / 60;
	const end = durationToSeconds(form.endTime) / 60;
	const duration = durationToSeconds(form.duration) / 60;
	if (start + duration >= DAY_MINUTES) return { field: "endTime", message: MIDNIGHT_ERROR };
	if (end < start) return { field: "endTime", message: END_BEFORE_START_ERROR };
	if (duration <= 0) return { field: "duration", message: NO_DURATION_ERROR };
}

/** Checks a calendar move or resize: the end must be after the start, on the same local day. */
export function rescheduleError(start: Date, end: Date): string | undefined {
	if (!(end.getTime() > start.getTime())) return END_BEFORE_START_ERROR;
	if (start.toDateString() !== end.toDateString()) return MIDNIGHT_ERROR;
}

/**
 * Why a form cannot be saved: the time-window rule, then the task/role assignment unless it is a
 * draft. The commands run it before every save; the modals use it to block the save shortcut.
 *
 * @returns The German message, or `undefined` when the form can be saved.
 */
export function saveBlockedReason({ form, task, roleId }: FormInput, asDraft: boolean, original?: TimeEntryFormValues): string | undefined {
	const windowError = validateTimeWindow(form, original);
	if (windowError) return windowError.message;
	if (!asDraft && !hasAssignment(task, roleId)) return "Bitte wähle eine Aufgabe und Rolle aus";
}

function formTimes(form: TimeEntryFormValues) {
	const duration = durationToSeconds(form.duration);
	const startTime = combineDateAndTime(form.date, form.startTime);
	const endTime = new Date(Date.parse(startTime) + duration * 1000).toISOString();
	return { startTime, endTime, duration };
}

function assignment(task?: TaskSelection | null) {
	if (task === undefined) return {};
	return {
		boardId: task?.boardId || null,
		boardName: task?.boardName,
		itemId: task?.itemId || null,
		itemName: task?.itemName,
		parentItemId: task?.parentItemId || null,
		parentItemName: task?.parentItemName || null,
	};
}

export function createTimeEntryCommands({ api, notify, refreshLists }: { api: ApiClient; notify: Notify; refreshLists: () => void }) {
	function success(message: string): CommandResult {
		notify(message, "positive", 2000);
		refreshLists();
		return { ok: true };
	}

	function requestFailure(err: unknown, fallback: string, { toast = fallback, conflict = false, permission = true } = {}): CommandResult {
		if (err instanceof ApiError) {
			if (permission && err.status === 403) {
				notify(NO_PERMISSION, "negative", 3000);
				return failure(NO_PERMISSION);
			}
			if (conflict && err.status === 409) {
				notify("Konflikt erkannt", "negative", 3000);
				return failure("Dieser Eintrag wurde von einem anderen Benutzer geändert.");
			}
		}
		notify(toast, "negative", 2000);
		return failure(errorMessage(err, fallback));
	}

	return {
		async createManual(input: SaveInput & { ownerId: string }): Promise<CommandResult> {
			if (!api.hasSession()) return failure(NO_SESSION);
			const { form, task, roleId, ownerId, asDraft } = input;
			const error = saveBlockedReason(input, asDraft);
			if (error) return failure(error);
			try {
				await api.post("/api/time-entries/manual", {
					userId: ownerId,
					taskName: task?.itemName,
					...assignment(task),
					roleId,
					comment: form.comment,
					date: form.date.toISOString(),
					...formTimes(form),
					asDraft,
				});
			} catch (err) {
				return requestFailure(err, "Fehler beim Speichern");
			}
			return success(asDraft ? "Entwurf gespeichert." : "Zeiteintrag gespeichert.");
		},

		async saveTimer(input: SaveInput & { entryId: string }): Promise<CommandResult> {
			if (!api.hasSession()) return failure(NO_SESSION);
			const { form, task, roleId, entryId, asDraft } = input;
			const error = saveBlockedReason(input, asDraft);
			if (error) return failure(error);
			try {
				await api.post("/api/timer/finalize", {
					entryId,
					taskName: asDraft ? task?.itemName : task?.itemName || "Unbenannter Zeit-Eintrag",
					...assignment(task),
					roleId,
					comment: form.comment,
					...formTimes(form),
					asDraft,
				});
			} catch (err) {
				return requestFailure(err, "Fehler beim Speichern des Zeiteintrags", { toast: "Fehler beim Speichern" });
			}
			return success(asDraft ? "Entwurf gespeichert." : "Zeiteintrag gespeichert.");
		},

		async update(entry: TimeEntry, input: FormInput & { ownerId?: string }): Promise<CommandResult> {
			if (!api.hasSession()) return failure(NO_SESSION);
			const { form, task, roleId, ownerId } = input;
			const finalized = isFinalized(entry);
			const error = saveBlockedReason(input, !finalized, entryFormValues(entry));
			if (error) return failure(error);
			try {
				const { startTime, endTime, duration } = formTimes(form);
				await api.patch(`/api/time-entries/${entry.id}`, {
					id: entry.id,
					comment: form.comment,
					...(finalized ? { board_id: task?.boardId, item_id: task?.itemId } : {}),
					role_id: roleId,
					duration,
					start_time: startTime,
					end_time: endTime,
					...(finalized && ownerId && ownerId !== entry.user_id ? { user_id: ownerId } : {}),
					expectedUpdatedAt: entry.updated_at,
				});
			} catch (err) {
				return requestFailure(err, UPDATE_ERROR, { conflict: true });
			}
			return success("Zeiteintrag aktualisiert");
		},

		async reschedule(entry: TimeEntry, start: Date, end: Date): Promise<CommandResult> {
			if (!api.hasSession()) {
				refreshLists();
				return failure(NO_SESSION);
			}
			const windowError = rescheduleError(start, end);
			if (windowError) {
				notify(windowError, "negative", 3000);
				return failure(windowError);
			}
			try {
				await api.patch(`/api/time-entries/${entry.id}`, {
					start_time: start.toISOString(),
					end_time: end.toISOString(),
					duration: Math.round((end.getTime() - start.getTime()) / 1000),
					expectedUpdatedAt: entry.updated_at,
				});
				notify("Zeiteintrag aktualisiert", "positive", 2000);
				return { ok: true };
			} catch (err) {
				return requestFailure(err, UPDATE_ERROR, { conflict: true });
			} finally {
				refreshLists();
			}
		},

		async remove(entry: TimeEntry): Promise<CommandResult> {
			if (!api.hasSession()) return failure(NO_SESSION);
			let undoToken: string;
			try {
				({ undoToken } = await api.delete<{ undoToken: string }>(`/api/time-entries/${entry.id}`));
			} catch (err) {
				return requestFailure(err, DELETE_ERROR);
			}
			notify("Eintrag gelöscht", "warning", 10_000, {
				actionLabel: "Rückgängig",
				onAction: async () => {
					try {
						await api.post(`/api/time-entries/${entry.id}/undo`, { undoToken });
					} catch (err) {
						requestFailure(err, "Fehler beim Wiederherstellen", { permission: false });
						return;
					}
					success("Eintrag wiederhergestellt");
				},
			});
			refreshLists();
			return { ok: true };
		},

		async removeMany(ids: string[]): Promise<CommandResult> {
			if (!api.hasSession()) return failure(NO_SESSION);
			let deleted: number;
			try {
				({ deleted } = await api.post<{ deleted: number }>("/api/time-entries/bulk-delete", { entryIds: ids }));
			} catch (err) {
				return requestFailure(err, DELETE_ERROR, { permission: false });
			}
			return success(`${deleted} Einträge gelöscht`);
		},
	};
}
