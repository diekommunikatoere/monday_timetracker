import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { addGrant, listGrants } from "@/lib/database/permissions";
import { HttpError } from "@/lib/http-error";
import { isPermissionKey } from "@/lib/permissions";

/**
 * GET /api/admin/permissions
 * All permission grants (to users and to monday teams). Admin only.
 */
export const GET = withCaller(
	async () => {
		const grants = await listGrants();
		return NextResponse.json({ success: true, grants });
	},
	{ admin: true },
);

/**
 * POST /api/admin/permissions
 * Grant a permission to one user or one team: body `{ permission, userId } | { permission, teamId }`.
 * Returns the created grant; `409` if that grant already exists. Admin only.
 */
export const POST = withCaller(
	async (request, caller) => {
		const admin = await caller.profile();

		const { permission, userId, teamId } = await request.json().catch(() => ({}));

		if (!isPermissionKey(permission)) {
			return NextResponse.json({ error: "Invalid permission" }, { status: 400 });
		}

		const hasUser = typeof userId === "string" && userId.length > 0;
		const hasTeam = (typeof teamId === "string" || typeof teamId === "number") && String(teamId).length > 0;
		if (hasUser === hasTeam) {
			return NextResponse.json({ error: "Exactly one of userId or teamId is required" }, { status: 400 });
		}

		try {
			const grant = await addGrant({
				permission,
				userId: hasUser ? userId : undefined,
				teamId: hasTeam ? String(teamId) : undefined,
				createdBy: admin.id,
			});
			return NextResponse.json({ success: true, grant });
		} catch (error: any) {
			if (error?.code === "23505") {
				throw new HttpError(409, "Grant already exists");
			}
			if (error?.code === "23503") {
				throw new HttpError(400, "Unknown user");
			}
			throw error;
		}
	},
	{ admin: true },
);
