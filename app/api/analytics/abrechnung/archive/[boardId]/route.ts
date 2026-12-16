import { NextResponse } from "next/server";

import { getAbrechnungData } from "@/lib/abrechnung";
import { withCaller } from "@/lib/caller";

/**
 * GET /api/analytics/abrechnung/archive/[boardId]
 *
 * Rolled-up budget items for a single archived budget-board period, fetched only
 * once a year is selected from the cheap list at `GET /api/analytics/abrechnung/archive`.
 */
export const GET = withCaller(async (_request, _caller, ctx: RouteContext<"/api/analytics/abrechnung/archive/[boardId]">) => {
	const { boardId } = await ctx.params;
	if (!boardId) {
		return NextResponse.json({ error: "Board ID is required" }, { status: 400 });
	}

	const boards = await getAbrechnungData("archived", boardId);

	return NextResponse.json({ boards });
});
