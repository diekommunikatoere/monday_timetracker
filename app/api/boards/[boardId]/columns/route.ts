/**
 * API Route: GET /api/boards/[boardId]/columns
 *
 * Fetches all columns for a specific monday.com board.
 * Returns columns with compatibility information for time tracking sync.
 */

import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getBoardColumns, getColumnsForPurpose, MondayColumnOption } from "@/lib/monday/columnSync";
import { SyncPurpose } from "@/types/database";

export const GET = withCaller(
	async (request, _caller, ctx: RouteContext<"/api/boards/[boardId]/columns">) => {
		const { boardId } = await ctx.params;

		// Validate boardId
		if (!boardId || isNaN(Number(boardId))) {
			return NextResponse.json({ error: "Invalid board ID" }, { status: 400 });
		}

		// Check if filtering by purpose
		const { searchParams } = new URL(request.url);
		const purpose = searchParams.get("purpose") as SyncPurpose | null;
		const compatibleOnly = searchParams.get("compatible") === "true";

		let columns: MondayColumnOption[];

		if (purpose) {
			// Get columns compatible with specific purpose
			columns = await getColumnsForPurpose(boardId, purpose);
		} else {
			// Get all columns
			columns = await getBoardColumns(boardId);

			// Optionally filter to compatible only
			if (compatibleOnly) {
				columns = columns.filter((col) => col.isCompatible);
			}
		}

		return NextResponse.json({
			success: true,
			boardId,
			columns,
			count: columns.length,
		});
	},
	{ admin: true },
);
