// POST /api/timer/pause — hold a running timer.
// timer_pause closes the open segment (the gap until resume is the pause) and sets
// the entry to 'paused'. Idempotent if it's already paused. Resuming is /api/timer/resume.
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

export const POST = withCaller(async (request, caller) => {
	console.log("[API /timer/pause] Received pause timer request");
	const userProfile = await caller.profile();

	const requestBody = await request.json().catch(() => ({}));
	const { entryId } = requestBody;

	if (!entryId) {
		return NextResponse.json({ error: "Missing entryId in request body" }, { status: 400 });
	}

	console.log("[API /timer/pause] Pausing timer for user:", userProfile.id, "entry:", entryId);

	const { data: entry, error } = await supabaseAdmin.rpc("timer_pause", {
		p_user_id: userProfile.id,
		p_entry_id: entryId,
	});

	if (error) throw error;

	return NextResponse.json({ entry });
});
