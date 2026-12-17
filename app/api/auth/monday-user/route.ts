// app/api/auth/monday-user/route.ts
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getEffectivePermissions } from "@/lib/database/permissions";
import { findOrCreateUserByMondayId } from "@/lib/database/users";
import { getUserDetails } from "@/lib/monday";
import { mintRealtimeToken } from "@/lib/supabase/realtime-token.server";

export const POST = withCaller(async (_request, caller) => {
	// Fetch user's details (name, email, teams, photos) from Monday directly —
	// avoids relying on the deprecated client-side `monday.api()` GraphQL call.
	const { name, email, teams, photo_urls } = await getUserDetails(caller.mondayUserId);
	const teamIds = teams.map((team) => team.id);

	// This uses supabaseAdmin from server.ts - safe on server
	const userProfile = await findOrCreateUserByMondayId(caller.mondayUserId, caller.accountId, email, name, teamIds, photo_urls, caller.isAdmin);

	const permissions = await getEffectivePermissions(userProfile, caller.isAdmin);

	// Minted after the profile exists, so first-time users get one too. Boot must
	// never fail on this: without `realtime` the client falls back to anon Realtime.
	let realtime: ReturnType<typeof mintRealtimeToken> | undefined;
	try {
		realtime = mintRealtimeToken({ profileId: userProfile.id, accountId: userProfile.monday_account_id });
	} catch (err) {
		console.error("[monday-user] realtime token mint failed:", err instanceof Error ? err.message : err);
	}

	return NextResponse.json({ userProfile, permissions, mondayUser: { name, email, photo_urls }, realtime });
});
