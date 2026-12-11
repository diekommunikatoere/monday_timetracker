// GET /api/timer — the user's active (non-finalized) timers, with live elapsed time.
// Replaces the old GET /api/timer/session. Backed by the get_active_timers RPC
// (running/paused/parked rows + computed elapsed_seconds); the client ticks the
// live second locally between updates.
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

export const GET = withCaller(async (_request, caller) => {
	const userProfile = await caller.profile();

	const { data, error } = await supabaseAdmin.rpc("get_active_timers", {
		p_user_id: userProfile.id,
	});

	if (error) throw error;

	return NextResponse.json({ timers: data ?? [] });
});
