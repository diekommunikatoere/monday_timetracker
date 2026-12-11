import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getAllBoardsGroupedByWorkspace } from "@/lib/monday";

/**
 * GET /api/admin/monday/boards
 * Fetch all active boards across all workspaces, grouped by workspace, for the
 * admin "Boards verwalten" picker.
 */
export const GET = withCaller(
	async () => {
		const groups = await getAllBoardsGroupedByWorkspace();

		return NextResponse.json({
			success: true,
			groups,
		});
	},
	{ admin: true },
);
