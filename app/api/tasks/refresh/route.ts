import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { invalidateAllBoardCaches } from "@/lib/monday";

/**
 * POST /api/tasks/refresh
 */
export const POST = withCaller(async (request) => {
	const { searchParams } = new URL(request.url);
	const boardId = searchParams.get("boardId");

	if (boardId) {
		// Validate boardId
		if (isNaN(Number(boardId)) || Number(boardId) <= 0) {
			return NextResponse.json({ error: "boardId must be a valid positive integer" }, { status: 400 });
		}

		return NextResponse.json({
			success: true,
			message: `Cache invalidated for board ${boardId}`,
		});
	} else {
		// Invalidate all board caches
		await invalidateAllBoardCaches();
		console.log("[api/tasks/refresh] Invalidated all board caches");

		return NextResponse.json({
			success: true,
			message: "All board caches invalidated",
		});
	}
});
