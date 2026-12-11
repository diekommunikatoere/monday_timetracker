import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getAllUserTimeEntries } from "@/lib/database";

export const GET = withCaller(async (_request, caller) => {
	const userProfile = await caller.profile();

	// Return the user's full entry history — search, filtering, and pagination
	// all run client-side (see stores/timeEntriesStore.ts +
	// components/dashboard/hooks/useFilteredTimeEntries.ts), so there are no
	// page/pageSize query params here.
	const { entries } = await getAllUserTimeEntries(userProfile.id);

	return NextResponse.json({ entries });
});
