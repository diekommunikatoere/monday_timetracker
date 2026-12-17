// app/api/auth/realtime-token/route.ts
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { HttpError } from "@/lib/http-error";
import { mintRealtimeToken } from "@/lib/supabase/realtime-token.server";

/**
 * GET /api/auth/realtime-token
 *
 * Mints a fresh short-lived Supabase Realtime JWT for the caller. The browser's
 * token provider (`lib/supabase/realtime-auth.ts`) calls this before the current
 * token expires; on a 401 it refreshes the monday session token once and retries.
 */
export const GET = withCaller(async (_request, caller) => {
	const profile = await caller.profile();

	let realtime;
	try {
		realtime = mintRealtimeToken({ profileId: profile.id, accountId: profile.monday_account_id });
	} catch (err) {
		console.error("[realtime-token] mint failed:", err instanceof Error ? err.message : err);
		throw new HttpError(503, "Realtime-Token nicht verfügbar");
	}

	return NextResponse.json(realtime, { headers: { "Cache-Control": "no-store" } });
});
