import { NextResponse } from "next/server";

import { getAbrechnungData } from "@/lib/abrechnung";
import { withCaller } from "@/lib/caller";

/**
 * GET /api/analytics/abrechnung?from=<ISO>&to=<ISO>&refresh=1
 *
 * Returns the current fiscal year's budget boards, each with its budget items
 * rolled up (tracked time / cost / remaining budget across all linked job items).
 * Read-only report; see `lib/abrechnung.ts` for the rollup logic.
 *
 * `from`/`to` are optional ISO instants (see `AbrechnungDateRange`) that narrow the
 * rollup to that range — the Abrechnung toolbar's "Zeitraum" filter. They must be
 * absolute instants computed client-side (there is no server-side timezone; see
 * `lib/time/calculations.ts`), not bare `YYYY-MM-DD` strings. Unparseable or missing
 * values are silently treated as unbounded on that side rather than erroring, since
 * an all-time rollup is a safe default.
 *
 * `refresh=1` bypasses `getBudgetBoardItems`'s Redis cache (see `lib/monday.ts`) and
 * rewrites it — the toolbar's "Aktualisieren" button, for when a budget/status value was
 * just edited directly in monday and the cache's TTL hasn't lapsed yet.
 */
export const GET = withCaller(async (request) => {
	const fromParam = request.nextUrl.searchParams.get("from");
	const toParam = request.nextUrl.searchParams.get("to");
	const startDate = fromParam && !isNaN(new Date(fromParam).getTime()) ? fromParam : null;
	const endDate = toParam && !isNaN(new Date(toParam).getTime()) ? toParam : null;
	const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";

	const boards = await getAbrechnungData("active", undefined, { startDate, endDate }, forceRefresh);

	return NextResponse.json({ boards });
});
