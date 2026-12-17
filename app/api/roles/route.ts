// app/api/roles/route.ts
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * GET /api/roles
 *
 * Billing roles for the role pickers (`useRoles`). Returns `id`, `name` and
 * `is_active` only; `hourly_rate` stays server-side. Filtering and sorting
 * happen in the hook.
 */
export const GET = withCaller(async () => {
	const { data, error } = await supabaseAdmin.from("role").select("id, name, is_active");
	if (error) throw error;
	return NextResponse.json({ roles: data ?? [] });
});
