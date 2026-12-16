import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getTeams } from "@/lib/monday";

/**
 * GET /api/admin/monday/teams
 * All teams of the monday account (id + name + picture), for the permission-grant team picker.
 * Admin only. Returns `[]` (not an error) when the monday API is unavailable so the UI can
 * fall back to showing raw team ids.
 */
export const GET = withCaller(
	async () => {
		const teams = await getTeams();
		return NextResponse.json({ success: true, teams });
	},
	{ admin: true },
);
