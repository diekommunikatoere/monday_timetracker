import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { syncAfterDelete } from "@/lib/columnSync";
import { softDeleteTimeEntry } from "@/lib/database";

/**
 * POST /api/time-entries/bulk-delete
 * Bulk delete time entries with batching. Owner-only by design: bulk actions never touch
 * other users' entries, even for users holding `time_entries.manage_others`.
 */
export const POST = withCaller(async (request, caller) => {
	const userProfile = await caller.profile();
	const userId = userProfile.id;

	const body = await request.json();
	const { entryIds } = body;

	if (!Array.isArray(entryIds) || entryIds.length === 0) {
		return NextResponse.json({ error: "Invalid entry IDs" }, { status: 400 });
	}

	const BATCH_SIZE = 20;
	const results = {
		success: 0,
		failed: 0,
		errors: [] as string[],
	};

	// Process in batches
	for (let i = 0; i < entryIds.length; i += BATCH_SIZE) {
		const batch = entryIds.slice(i, i + BATCH_SIZE);

		// Process batch in parallel
		const batchResults = await Promise.allSettled(
			batch.map(async (id: string) => {
				const { entry } = await softDeleteTimeEntry(id, userId, { canManageOthers: false });

				// Queue sync (non-blocking)
				syncAfterDelete(entry, userId).catch((err) => {
					console.error(`[API] Error queueing sync for entry ${id}:`, err);
				});

				return entry;
			}),
		);

		// Count results
		batchResults.forEach((result, index) => {
			if (result.status === "fulfilled") {
				results.success++;
			} else {
				results.failed++;
				results.errors.push(`Entry ${batch[index]}: ${result.reason?.message || "Unknown error"}`);
			}
		});
	}

	return NextResponse.json({
		success: true,
		deleted: results.success,
		failed: results.failed,
		errors: results.errors.length > 0 ? results.errors : undefined,
	});
});
