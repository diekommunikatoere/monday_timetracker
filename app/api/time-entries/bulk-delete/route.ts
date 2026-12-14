import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { actorOf, timeEntryWrites } from "@/lib/time-entries";

/**
 * POST /api/time-entries/bulk-delete
 * Bulk delete time entries with batching. Owner-only by design: bulk actions never touch
 * other users' entries, even for users holding `time_entries.manage_others`.
 */
export const POST = withCaller(async (request, caller) => {
	const actor = await actorOf(caller);

	const body = await request.json();
	const { entryIds } = body;

	if (!Array.isArray(entryIds) || entryIds.length === 0) {
		return NextResponse.json({ error: "Invalid entry IDs" }, { status: 400 });
	}

	const results = await timeEntryWrites.removeMany(actor, entryIds);

	return NextResponse.json({
		success: true,
		deleted: results.deleted,
		failed: results.failed,
		errors: results.errors.length > 0 ? results.errors : undefined,
	});
});
