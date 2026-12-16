// app/api/cron/cleanup-soft-deletes/route.ts
import { NextRequest, NextResponse } from "next/server";

import { purgeTrashedMondayItems } from "@/lib/database";
import { timeEntryWrites } from "@/lib/time-entries";

/**
 * GET /api/cron/cleanup-soft-deletes
 * Hard-deletes time entries soft-deleted more than 7 days ago and purges
 * monday items trashed more than 31 days ago (with their time entries).
 */
export async function GET(request: NextRequest) {
	try {
		// Verify cron secret for security
		const authHeader = request.headers.get("authorization");
		const cronSecret = process.env.CRON_SECRET;

		// Check if cron secret is set
		if (!cronSecret) {
			console.error("[Cleanup] CRON_SECRET is not set in environment variables.");
			return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 401 });
		}

		// Check if authorization header matches the cron secret
		if (authHeader !== `Bearer ${cronSecret}`) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		// Hard-delete entries soft-deleted longer than the retention. No column sync here:
		// remove() already queued one, and the rollup RPCs exclude deleted_at rows.
		const purgedEntries = await timeEntryWrites.purgeExpired();

		// Permanently purge monday_items trashed > 31 days ago and their time entries.
		// No Monday sync needed — the item is already permanently gone from Monday.
		const purged = await purgeTrashedMondayItems();

		return NextResponse.json({
			success: true,
			purgedSoftDeletes: purgedEntries,
			purgedItems: purged.items,
			purgedTimeEntries: purged.timeEntries,
			timestamp: new Date().toISOString(),
		});
	} catch (error: any) {
		console.error("[Cleanup] Error in cleanup job:", error);
		return NextResponse.json({ error: error.message || "Cleanup job failed" }, { status: 500 });
	}
}
