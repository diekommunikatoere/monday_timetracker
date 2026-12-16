// Route to park a timer. This saves a timer as a draft time-entry.
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

export const POST = withCaller(async (request, caller) => {
	console.log("[API /timer/park] Received time-entry park request.");
	const userProfile = await caller.profile();
	const userId = userProfile.id;

	const requestBody = await request.json().catch(() => ({}));

	const entryId = requestBody.entryId;
	if (!entryId) {
		return NextResponse.json({ error: "Missing entryId in request body" }, { status: 400 });
	}

	const entryComment = requestBody.entryComment; // Optional comment for the parked entry

	console.log("[API /timer/park] Parking timer for user:", userId, "entry:", entryId, "comment:", entryComment);

	// Call the Supabase RPC function to park the timer
	const { error: parkError } = await supabaseAdmin.rpc("timer_park", {
		p_user_id: userId,
		p_entry_id: entryId,
		p_comment: entryComment || undefined,
	});

	if (parkError) throw parkError;

	return NextResponse.json({ success: true });
});
