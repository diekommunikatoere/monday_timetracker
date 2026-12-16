import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getBatchBoardTasks } from "@/lib/monday";

/**
 * POST /api/tasks/batch
 */
export const POST = withCaller(async (request) => {
	const { boardIds } = await request.json();

	// Validate boardIds
	if (!boardIds || !Array.isArray(boardIds) || boardIds.length === 0) {
		return NextResponse.json({ error: "boardIds must be a non-empty array" }, { status: 400 });
	}

	// Validate each boardId
	for (const boardId of boardIds) {
		if (!boardId || isNaN(Number(boardId)) || Number(boardId) <= 0) {
			return NextResponse.json({ error: `Invalid boardId: ${boardId}. Must be a valid positive integer` }, { status: 400 });
		}
	}

	// Limit the number of boards that can be fetched at once
	const MAX_BOARDS = 10;
	if (boardIds.length > MAX_BOARDS) {
		return NextResponse.json({ error: `Cannot fetch more than ${MAX_BOARDS} boards at once` }, { status: 400 });
	}

	const tasksMap = await getBatchBoardTasks(boardIds);

	// Convert Map to object for JSON response
	const tasksObject: Record<string, { groups: any[] }> = {};
	for (const [boardId, tasks] of tasksMap) {
		tasksObject[boardId] = tasks;
	}

	return NextResponse.json(tasksObject);
});
