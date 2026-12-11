import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

export const POST = withCaller(async (request, caller) => {
	console.log("[API /timer/reset] Received reset request.");
	const userProfile = await caller.profile();
	const userId = userProfile.id;

	const requestBody = await request.json().catch(() => ({}));

	const entryId = requestBody.entryId;
	if (!entryId) {
		return NextResponse.json({ error: "Missing entryId in request body" }, { status: 400 });
	}

	console.log("[API /timer/reset] Resetting timer for user:", userId, "entry:", entryId);

	// Call the Supabase RPC function to reset the timer
	const { error: resetError } = await supabaseAdmin.rpc("timer_reset", {
		p_user_id: userId,
		p_entry_id: entryId,
	});

	if (resetError) throw resetError;

	return NextResponse.json({ success: true });
});
