// POST /api/timer/finalize — promote a running/paused/parked timer into a durable,
// finalized time entry (or, with asDraft, keep it parked while still applying the
// explicit time window and an optional task and role). Single atomic RPC (timer_finalize)
// that closes the open segment, honors the explicit start/end the user saw in the
// Save modal, applies the 1–59s→60s rounding, bootstraps any missing monday
// dimension rows, and sets timer_state — no separate soft-reset/session cleanup
// needed.
//
// timer_finalize consolidates the legacy finalize_time_entry + finalize_draft RPCs.
// Column sync (write-back to monday) is a TS-side concern the RPC does not handle,
// so it stays here — and is skipped entirely for asDraft, since a parked row doesn't
// feed monday totals.
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { actorOf, timeEntryWrites } from "@/lib/time-entries";

import type { FinalizeTimerInput } from "@/lib/time-entries";

export const POST = withCaller(async (request, caller) => {
	const actor = await actorOf(caller);
	const body: FinalizeTimerInput = await request.json().catch(() => ({}) as FinalizeTimerInput);

	const entry = await timeEntryWrites.finalize(actor, body);

	return NextResponse.json({ success: true, entry });
});
