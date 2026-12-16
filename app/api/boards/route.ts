import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * GET /api/boards
 *
 * Returns the admin-enabled, admin-ordered set of boards for the runtime board
 * picker (timer/manual/edit modals). Replaces the old widget-context-derived
 * board list now that the app also runs as a workspace app (no `boardIds` in
 * context). Every signed-in user can call this — it's not admin-gated.
 */
export const GET = withCaller(async () => {
	const { data, error } = await supabaseAdmin.from("board_config").select("board_id, sort_order, monday_board(name), settings").eq("display_enabled", true).order("sort_order", { ascending: true });

	if (error) {
		console.error("Error fetching display boards:", error);
		return NextResponse.json({ error: "Failed to fetch boards" }, { status: 500 });
	}

	const boards = (data || [])
		.filter((row: any) => row.settings?.["board_selectable"] === true)
		.map((row: any) => ({
			value: row.board_id,
			label: row.monday_board?.name || row.board_id,
			jobsSelectable: row.settings?.["jobs_selectable"] ?? false,
			sortOrder: row.sort_order,
		}));

	return NextResponse.json({ boards });
});
