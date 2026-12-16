# Glossary

Domain terms for the time-entry lifecycle, permissions, sync, and core modules in this repository.

## Domain terms

- **Time entry**: A row in `time_entry` representing a tracked interval of work, from a live timer through a saved draft to a finalized record.
- **Timer state**: The lifecycle state stored on `time_entry.timer_state` (`running | paused | parked | finalized`).
- **Time window**: An entry's start and end. The end must be after the start and on the same local day as its "Datum" (no overnight entries; an end at 24:00 counts as the next day). The client enforces the same-day rule (`validateTimeWindow`, `rescheduleError`), because the server has no local timezone; the server and the `time_entry_end_not_before_start` constraint enforce only end after start. About 20 legacy finalized overnight entries remain valid and can be edited as long as their date and times stay unchanged.
- **Active timer**: A `time_entry` in state `running` or `paused`. Only one active timer is allowed per user; its run intervals live in `timer_segment`.
- **Draft**: A `time_entry` in state `parked`. Saved but not finalized; may be partly assigned (board, item, and role are all optional, and manual drafts keep whatever assignment was sent). On every write, an omitted field (`undefined`) keeps the stored value and `null` clears it. Excluded from totals and monday column sync, except in Auswertung, which shows drafts in their own "Entwürfe" column and counts them in "Gesamt".
- **Finalized entry**: A `time_entry` in state `finalized`. Requires a full assignment (board, item, and role), counts toward totals, and syncs to monday board columns.
- **Assignment**: The trio of `board_id`, `item_id`, and `role_id` linking an entry to work on monday.com. A subitem's time counts toward its parent item. "Task" is the UI's older word for item.
- **Owner**: The user credited with the time (`time_entry.user_id`, an internal `user_profiles.id` UUID).
- **Actor**: The user performing a write (`created_by`, `updated_by`, `deleted_by`). Differs from the owner when someone with `time_entries.manage_others` (or an admin) writes on another user's behalf.
- **Caller**: The authenticated monday user behind an HTTP API request (verified via monday session-token JWT and resolved to a `user_profiles` row and permissions).
- **Column sync**: Write-back of aggregated time, per-role breakdown, and remaining budget to configured monday board columns (`lib/columnSync.ts`). Runs **immediate** (inline/fire-and-forget on user time-entry mutations) or **queued** (deferred via Redis `sync_queue:*` or Sentinel Pipes for webhook-driven bursts).
- **Soft delete**: Reversible deletion that sets `deleted_at` and `deleted_by` on `time_entry` and returns an **undo token**. The row is kept for **7 days** (retention), then hard-deleted. Running or paused timers cannot be soft-deleted (409), and a soft-deleted entry cannot be edited, finalized, or deleted again (404).
- **Undo token**: A short-lived base64 payload (`{ entryId, userId, exp }`) returned by soft delete that lets the actor restore the entry. The client shows the undo notification for **10 s**; the server accepts the token for **10 min** (undo window).
- **Duplicate**: "Duplizieren" in the row menu or calendar context menu opens the manual-entry modal prefilled from a finalized or draft entry (`duplicatePrefill`): same start and end times, duration, assignment, comment, and draft switch, dated today. Saving creates a new entry owned by the current user, whoever owned the original, so any visible entry can be duplicated.
- **Hard delete**: Permanent `DELETE` of a `time_entry` row (run by the cleanup cron once the 7-day retention has passed, or immediately when discarding a timer via `timer_reset`).

## Core modules

- **Caller module**: Server-side request authentication and caller-resolution wrapper (`withCaller` / `createWithCaller`) that verifies the monday JWT, loads the `user_profiles` row, and checks admin/permission gates.
- **Time-entry writes module**: Server-side write boundary (`createTimeEntryWrites`) owning time-entry insert, update, soft-delete, restore, and validation rules.
- **Client API module**: Shared browser HTTP client (`createApiClient`) that attaches the monday session token, sets headers, and parses `{ error }` responses uniformly.
- **Time-entry commands module**: Client-side command boundary (`createTimeEntryCommands`) that translates UI actions and form inputs (dates, same-day time windows, drafts, undoable deletes) into API calls and store updates.
