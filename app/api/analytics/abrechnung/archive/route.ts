import { NextResponse } from "next/server";

import { getArchivedBudgetBoards } from "@/lib/abrechnung";
import { withCaller } from "@/lib/caller";

/**
 * GET /api/analytics/abrechnung/archive
 *
 * Cheap "pick a year" list of archived budget-board periods — no monday API calls.
 * Backs the Abrechnung page's Archiv section; a specific period's rolled-up data is
 * fetched only once selected, via `GET /api/analytics/abrechnung/archive/[boardId]`.
 */
export const GET = withCaller(async () => {
	const periods = await getArchivedBudgetBoards();

	return NextResponse.json({ periods });
});
