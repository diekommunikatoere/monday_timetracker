import { NextResponse } from "next/server";

import { getAuswertungData } from "@/lib/auswertung";
import { withCaller } from "@/lib/caller";
import { HttpError } from "@/lib/http-error";
import { PERMISSIONS } from "@/lib/permissions";

/**
 * GET /api/analytics/auswertung?from=<ISO>&to=<ISO>
 *
 * Returns every user's tracked time for the given week, split into billable /
 * non-billable / draft buckets plus a per-role breakdown. Read-only report;
 * see `lib/auswertung/loader.ts` for the rollup logic.
 *
 * `from`/`to` are **required** ISO instants (unlike Abrechnung's optional range) —
 * they must be absolute instants computed client-side (there is no server-side
 * timezone; see `lib/time/calculations.ts`'s `startOfISOWeek`/`endOfISOWeek`), not
 * bare `YYYY-MM-DD` strings. An unbounded scan across every user's entire history
 * would be the most expensive query in the app, and the client always has a week
 * selected, so missing/unparseable bounds are a 400 rather than "unbounded".
 *
 * Gated the same as the `/dashboards/analytics/auswertung` page (the
 * `analytics.auswertung` permission or admin) — enforced here server-side,
 * not just by `DashboardMenuButton` hiding the nav link (which Abrechnung's route
 * relies on alone today).
 */
export const GET = withCaller(async (request, caller) => {
	if (!(await caller.can(PERMISSIONS.VIEW_AUSWERTUNG))) {
		throw new HttpError(403, "Keine Berechtigung");
	}

	const fromParam = request.nextUrl.searchParams.get("from");
	const toParam = request.nextUrl.searchParams.get("to");
	const startDate = fromParam && !isNaN(new Date(fromParam).getTime()) ? fromParam : null;
	const endDate = toParam && !isNaN(new Date(toParam).getTime()) ? toParam : null;

	if (!startDate || !endDate) {
		return NextResponse.json({ error: "'from' and 'to' query parameters are required ISO instants" }, { status: 400 });
	}

	const users = await getAuswertungData({ startDate, endDate });

	return NextResponse.json({ users });
});
