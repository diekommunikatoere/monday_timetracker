import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { actorOf, timeEntryWrites } from "@/lib/time-entries";

/**
 * POST /api/time-entries/[id]/undo
 * Restore a soft-deleted time entry
 */
export const POST = withCaller(async (request, caller, ctx: RouteContext<"/api/time-entries/[id]/undo">) => {
	const actor = await actorOf(caller);

	try {
		const { id } = await ctx.params;
		const body = await request.json();
		const { undoToken } = body;

		if (!undoToken) {
			return NextResponse.json({ error: "Missing undo token" }, { status: 400 });
		}

		const restoredEntry = await timeEntryWrites.restore(actor, id, undoToken);

		return NextResponse.json({
			success: true,
			restored: restoredEntry,
		});
	} catch (error: any) {
		console.error("[API] Error restoring time entry:", error);
		return NextResponse.json({ error: error.message || "Failed to restore time entry" }, { status: error.statusCode === 403 ? 403 : 400 });
	}
});
