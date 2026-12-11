// POST /api/timer/start — begin a new running timer.
// timer_start opens a fresh running timer with its first segment. Resuming a paused/parked
// timer is a separate route (/api/timer/resume). Optional board/item/role pre-assign the entry
// (e.g. when started from the item sidebar).
//
// INTERIM single-timer guard (see supabase/migrations/027_timer_start_single_timer_guard.sql):
// the RPC refuses to start when the user already has an active (running/paused) timer and
// raises 'ACTIVE_TIMER_EXISTS'. That maps to HTTP 409 here so the client can re-sync to the
// existing timer instead of creating a new one. This supersedes the "pause any running timer
// and start a new one" behavior 025 originally shipped, which is meant to return once the
// multi-timer O2 confirm dialog exists.
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { HttpError } from "@/lib/http-error";
import { supabaseAdmin } from "@/lib/supabase/server";

export const POST = withCaller(async (request, caller) => {
	console.log("[API /timer/start] Received start timer request");
	const userProfile = await caller.profile();

	const requestBody = await request.json().catch(() => ({}));
	const { boardId, itemId, roleId } = requestBody;

	const { data: entry, error } = await supabaseAdmin.rpc("timer_start", {
		p_user_id: userProfile.id,
		p_board_id: boardId || undefined,
		p_item_id: itemId || undefined,
		p_role_id: roleId || undefined,
	});

	if (error) {
		if (error.message?.includes("ACTIVE_TIMER_EXISTS")) {
			throw new HttpError(409, "Es läuft bereits ein Timer.");
		}
		throw error;
	}

	return NextResponse.json({ entry });
});
