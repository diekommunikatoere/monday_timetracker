import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { queueItemSync } from "@/lib/columnSync";
import { restoreTimeEntry } from "@/lib/database";
import { PERMISSIONS } from "@/lib/permissions";

/**
 * POST /api/time-entries/[id]/undo
 * Restore a soft-deleted time entry
 */
export const POST = withCaller(async (request, caller, ctx: RouteContext<"/api/time-entries/[id]/undo">) => {
	const userProfile = await caller.profile();
	const userId = userProfile.id;
	const canManageOthers = await caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES);

	try {
		const { id } = await ctx.params;
		const body = await request.json();
		const { undoToken } = body;

		if (!undoToken) {
			return NextResponse.json({ error: "Missing undo token" }, { status: 400 });
		}

		// Restore the entry
		const restoredEntry = await restoreTimeEntry(id, userId, undoToken, { canManageOthers });

		// Queue sync operation (non-blocking)
		if (restoredEntry.item_id && restoredEntry.board_id) {
			queueItemSync(restoredEntry.item_id, restoredEntry.board_id, userId, restoredEntry.id).catch((err) => {
				console.error("[API] Error queueing sync after undo:", err);
			});
		}

		return NextResponse.json({
			success: true,
			restored: restoredEntry,
		});
	} catch (error: any) {
		console.error("[API] Error restoring time entry:", error);
		return NextResponse.json({ error: error.message || "Failed to restore time entry" }, { status: error.statusCode === 403 ? 403 : 400 });
	}
});
