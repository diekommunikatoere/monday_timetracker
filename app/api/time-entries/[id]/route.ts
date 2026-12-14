import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { actorOf, timeEntryWrites } from "@/lib/time-entries";

/**
 * `PATCH /api/time-entries/[id]` — update one time entry's editable fields.
 */
export const PATCH = withCaller(async (request, caller, ctx: RouteContext<"/api/time-entries/[id]">) => {
	const actor = await actorOf(caller);
	const { id } = await ctx.params;
	const body = await request.json();
	const { expectedUpdatedAt, ...updates } = body;

	const newEntry = await timeEntryWrites.update(actor, id, updates, expectedUpdatedAt);

	return NextResponse.json({
		success: true,
		data: newEntry,
	});
});

/**
 * DELETE /api/time-entries/[id]
 * Soft-delete a time entry with undo support. Owners and users holding
 * `time_entries.manage_others` may delete; others get `403`.
 */
export const DELETE = withCaller(async (_request, caller, ctx: RouteContext<"/api/time-entries/[id]">) => {
	const actor = await actorOf(caller);
	const { id } = await ctx.params;

	const { undoToken } = await timeEntryWrites.remove(actor, id);

	return NextResponse.json({
		success: true,
		deleted: true,
		undoToken,
		message: "Eintrag erfolgreich gelöscht",
	});
});
