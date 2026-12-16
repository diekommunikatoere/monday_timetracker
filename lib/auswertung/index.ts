/**
 * lib/auswertung — Auswertung (per-user weekly utilization) read orchestrator.
 *
 * Answers a question none of the existing rollup RPCs can: "how did each person's
 * week split between billable, non-billable and draft time" — a per-user,
 * cross-board report with no item/board scoping at all. Every RPC in the Abrechnung
 * family (`get_item_total_time`, `get_item_time_by_role`, `get_items_time_by_role`,
 * `calculate_remaining_budget`) requires a set of monday item ids as its first
 * argument, so this uses its own: `get_users_time_by_role`
 * (`supabase/migrations/041_users_time_by_role.sql`, drafts added in
 * `050_users_time_by_role_drafts.sql`).
 *
 * The rollup itself is the pure `createAuswertungLoader` (`./loader.ts`); this file
 * only wires its ports to Supabase.
 *
 * **Read-only.** Like `lib/abrechnung.ts`, nothing here writes back to monday —
 * this module is Supabase-only and makes no monday GraphQL calls at all.
 */

import { supabaseAdmin } from "@/lib/supabase/server";

import { createAuswertungLoader, type AuswertungProfile } from "./loader";

import type { AuswertungRateClass, AuswertungRoleBreakdown, AuswertungUserRow, AuswertungDateRange } from "@/types/auswertung";
import type { GetUsersTimeByRoleResult } from "@/types/database";

// Domain types live in `@/types/auswertung` (not here) so client code — the Zustand
// store, the page — can import them without pulling in this server-only module
// (which imports `lib/supabase/server`'s service-role client).
export type { AuswertungRateClass, AuswertungRoleBreakdown, AuswertungUserRow, AuswertungDateRange };

/**
 * Loads every `user_profiles` row and their tracked time for `range`, split into
 * billable / non-billable / draft buckets, plus the per-role breakdown behind each
 * bucket. See {@link createAuswertungLoader} for the rules.
 *
 * `range` is required: unlike Abrechnung's optional range, this is never unbounded —
 * an all-time scan across every user would be the most expensive query in the app,
 * and the client always has a week selected.
 */
export const getAuswertungData = createAuswertungLoader({
	async listProfiles() {
		const { data, error } = await supabaseAdmin.from("user_profiles").select("id, name, photo_urls, is_active").order("name");
		if (error) {
			console.error("[getAuswertungData] Error loading user_profiles:", error);
			throw new Error("Failed to load users");
		}
		return (data ?? []) as AuswertungProfile[];
	},
	async usersTimeByRole(range) {
		// The generated `Functions` entry marks every column non-null; the hand-written
		// `GetUsersTimeByRoleResult` keeps the real nullability (role-less rows).
		const { data, error } = await supabaseAdmin.rpc("get_users_time_by_role", { p_start_date: range.startDate, p_end_date: range.endDate });
		if (error) {
			console.error("[getAuswertungData] get_users_time_by_role failed:", error);
			throw new Error("Failed to load Auswertung data");
		}
		return (data ?? []) as unknown as GetUsersTimeByRoleResult[];
	},
});
