import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { actorOf, timeEntryWrites } from "@/lib/time-entries";

/**
 * POST /api/time-entries/[id]/undo
 * Restore a soft-deleted time entry
 */
export const POST = withCaller(async (request, caller, ctx: RouteContext<"/api/time-entries/[id]/undo">) => {
	const actor = await actorOf(caller);
	const { id } = await ctx.params;
	const body = await request.json();
	const { undoToken } = body;

	const restoredEntry = await timeEntryWrites.restore(actor, id, undoToken);

	return NextResponse.json({
		success: true,
		restored: restoredEntry,
	});
});
