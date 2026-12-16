// PATCH /api/timer/comment — debounced auto-save of the live timer's comment.
//
// A live timer IS a non-finalized time_entry, so saving the comment is a direct,
// ownership-guarded UPDATE of time_entry.comment — not a state transition, so it
// needs no RPC. Guarded to non-finalized rows so a finalized entry can't be edited
// through this path (those use the edit modal). Realtime on time_entry then
// propagates the new comment to the user's other devices.
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

export const PATCH = withCaller(async (request, caller) => {
	const userProfile = await caller.profile();

	const requestBody = await request.json().catch(() => ({}));
	const { entryId, comment } = requestBody;

	if (!entryId) {
		return NextResponse.json({ error: "Missing entryId in request body" }, { status: 400 });
	}

	const { error } = await supabaseAdmin
		.from("time_entry")
		.update({ comment: comment ?? "", updated_at: new Date().toISOString(), updated_by: userProfile.id })
		.eq("id", entryId)
		.eq("user_id", userProfile.id)
		.neq("timer_state", "finalized");

	if (error) throw error;

	return NextResponse.json({ success: true });
});
