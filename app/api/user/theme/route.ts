import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { updateUserThemeByMondayId } from "@/lib/database/users";

export const POST = withCaller(async (request, caller) => {
	const { theme } = await request.json();

	if (!theme) {
		return NextResponse.json({ error: "Missing theme" }, { status: 400 });
	}

	await updateUserThemeByMondayId(caller.mondayUserId, theme);

	return NextResponse.json({ success: true });
});
