/**
 * lib/auswertung/loader.ts — pure Auswertung rollup, behind ports at the Supabase boundary.
 *
 * `createAuswertungLoader` folds the flat `get_users_time_by_role` rows into one
 * {@link AuswertungUserRow} per user. It never touches Supabase itself: the wired
 * instance (`getAuswertungData` in `./index.ts`) supplies the two ports, and tests
 * supply fakes.
 */

import type { AuswertungDateRange, AuswertungRateClass, AuswertungRoleBreakdown, AuswertungUserRow } from "@/types/auswertung";
import type { GetUsersTimeByRoleResult } from "@/types/database";

/** The `user_profiles` columns the Auswertung view needs. */
export interface AuswertungProfile {
	id: string;
	name: string | null;
	photo_urls: unknown;
	is_active: boolean;
}

/**
 * Ports of {@link createAuswertungLoader}.
 *
 * @property listProfiles    - Every `user_profiles` row, in name order. Throws on failure.
 * @property usersTimeByRole - `get_users_time_by_role` rows for `range`. Throws on failure.
 */
export interface AuswertungLoaderPorts {
	listProfiles: () => Promise<AuswertungProfile[]>;
	usersTimeByRole: (range: AuswertungDateRange) => Promise<GetUsersTimeByRoleResult[]>;
}

/** Display name of the drafts that have no role yet. */
const NO_ROLE_NAME = "Ohne Rolle";

/** Best-effort extraction of a small avatar URL from the `photo_urls` jsonb bag; tolerates any shape. */
function extractPhotoUrl(photoUrls: unknown): string | null {
	if (!photoUrls || typeof photoUrls !== "object") return null;
	const urls = photoUrls as Record<string, unknown>;
	const candidate = urls.thumb_small ?? urls.thumb ?? urls.small;
	return typeof candidate === "string" ? candidate : null;
}

/**
 * Classifies a `get_users_time_by_role` row into the Auswertung rate bucket.
 * Drafts win over the role rate; legacy role-less finalized time is non-billable
 * (it has no rate, and new finalized entries always carry a role).
 */
function classifyRow(row: GetUsersTimeByRoleResult): AuswertungRateClass {
	if (row.is_draft) return "draft";
	return row.role_id !== null && Number(row.hourly_rate ?? 0) > 0 ? "billable" : "nonBillable";
}

/**
 * Builds the Auswertung loader from its ports.
 *
 * The loader returns every user exactly once, in the order `listProfiles` gives,
 * including users with no tracked time in `range` (zero-filled): Auswertung is
 * meant to surface gaps, not just activity, so a quiet week must render as `0 h`,
 * not as a missing row.
 *
 * @param ports - See {@link AuswertungLoaderPorts}.
 * @returns A function from a required week range (see {@link AuswertungDateRange})
 *          to one {@link AuswertungUserRow} per profile.
 */
export function createAuswertungLoader({ listProfiles, usersTimeByRole }: AuswertungLoaderPorts) {
	return async function loadAuswertung(range: AuswertungDateRange): Promise<AuswertungUserRow[]> {
		const [users, rows] = await Promise.all([listProfiles(), usersTimeByRole(range)]);

		// One grouping pass over the flat per-role result set, mirroring the
		// `Map`-fold in `lib/abrechnung.ts`'s `rollupBudgetItem`.
		const rowsByUserId = new Map<string, GetUsersTimeByRoleResult[]>();
		for (const row of rows) {
			const existing = rowsByUserId.get(row.user_id);
			if (existing) existing.push(row);
			else rowsByUserId.set(row.user_id, [row]);
		}

		return users.map((user) => {
			const seconds: Record<AuswertungRateClass, number> = { billable: 0, nonBillable: 0, draft: 0 };

			const byRole: AuswertungRoleBreakdown[] = (rowsByUserId.get(user.id) ?? [])
				.map((row) => {
					const rateClass = classifyRow(row);
					seconds[rateClass] += row.total_seconds;

					return {
						roleId: row.role_id,
						roleName: row.role_name ?? NO_ROLE_NAME,
						rateClass,
						hourlyRate: Number(row.hourly_rate ?? 0),
						totalSeconds: row.total_seconds,
						entryCount: row.entry_count,
						colorHex: row.role_color_hex ?? undefined,
					} satisfies AuswertungRoleBreakdown;
				})
				.sort((a, b) => b.totalSeconds - a.totalSeconds);

			return {
				userId: user.id,
				name: user.name || "Unbekannt",
				photoUrl: extractPhotoUrl(user.photo_urls),
				isActive: user.is_active !== false,
				billableSeconds: seconds.billable,
				nonBillableSeconds: seconds.nonBillable,
				draftSeconds: seconds.draft,
				totalSeconds: seconds.billable + seconds.nonBillable + seconds.draft,
				byRole,
			} satisfies AuswertungUserRow;
		});
	};
}
