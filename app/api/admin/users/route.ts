import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * GET /api/admin/users
 *
 * Returns all `user_profiles` rows (active and inactive) for the admin's
 * monday account, sorted by name. Powers the admin "Benutzer" tab and lets
 * `PermissionsTab` resolve labels for inactive users who still hold grants.
 */
export const GET = withCaller(
	async (_request, caller) => {
		const { data: users, error } = await supabaseAdmin.from("user_profiles").select("id, monday_user_id, name, email, photo_urls, is_admin, is_active, updated_at").eq("monday_account_id", caller.accountId).order("name", { ascending: true });

		if (error) {
			console.error("Error fetching admin users:", error);
			return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
		}

		return NextResponse.json({
			success: true,
			users: users ?? [],
		});
	},
	{ admin: true },
);
