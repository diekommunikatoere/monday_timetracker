import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { actorOf, timeEntryWrites } from "@/lib/time-entries";

import type { CreateTimeEntryInput } from "@/lib/time-entries";

export const POST = withCaller(async (request, caller) => {
	const actor = await actorOf(caller);
	const body: CreateTimeEntryInput = await request.json();

	const timeEntry = await timeEntryWrites.create(actor, body);

	return NextResponse.json({
		success: true,
		data: timeEntry,
	});
});
