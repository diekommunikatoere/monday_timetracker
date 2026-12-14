import { ApiError, errorMessage } from "@/lib/api-client/client";
import { isFinalized } from "@/lib/time-entry-state";
import { durationToSeconds } from "@/lib/time/calculations";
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

function validate({ form, task, roleId }: FormInput, asDraft: boolean): string | undefined {
	if (durationToSeconds(form.duration) <= 0) return "Bitte gib eine Dauer an";
	if (!asDraft && !hasAssignment(task, roleId)) return "Bitte wähle eine Aufgabe und Rolle aus";
}

function formTimes(form: TimeEntryFormValues) {
	const duration = durationToSeconds(form.duration);
	const startTime = combineDateAndTime(form.date, form.startTime);
	const endTime = combineDateAndTime(form.date, form.endTime);
	return { startTime, endTime, duration };
}

function assignment(task?: TaskSelection | null) {
	return {
		boardId: task?.boardId,
		boardName: task?.boardName,
		itemId: task?.itemId,
		itemName: task?.itemName,
		parentItemId: task?.parentItemId,
		parentItemName: task?.parentItemName,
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
			const error = validate(input, asDraft);
			if (error) return failure(error);
			try {
				await api.post("/api/time-entries/manual", {
					userId: ownerId,
					taskName: asDraft ? undefined : task?.itemName,
					...assignment(asDraft ? undefined : task),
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
			const error = validate(input, asDraft);
			if (error) return failure(error);
			try {
				const { startTime, duration } = formTimes(form);
				await api.post("/api/timer/finalize", {
					entryId,
					taskName: asDraft ? undefined : task?.itemName || "Unbenannter Zeit-Eintrag",
					...assignment(asDraft ? undefined : task),
					parentItemId: asDraft ? undefined : task?.parentItemId || null,
					parentItemName: asDraft ? undefined : task?.parentItemName || null,
					roleId,
					comment: form.comment,
					duration,
					startTime,
					endTime: new Date(Date.parse(startTime) + duration * 1000).toISOString(),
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
			const error = validate(input, !finalized);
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
			try {
				if (!api.hasSession()) return failure(NO_SESSION);
				await api.patch(`/api/time-entries/${entry.id}`, {
					start_time: start.toISOString(),
					end_time: end.toISOString(),
					duration: Math.round((end.getTime() - start.getTime()) / 1000),
					expectedUpdatedAt: entry.updated_at,
					...(isFinalized(entry) ? { board_id: entry.board_id, item_id: entry.item_id, role_id: entry.role_id } : {}),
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
			notify("Eintrag gelöscht", "warning", 5000, {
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
