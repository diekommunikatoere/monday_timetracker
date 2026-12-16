import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { removeGrant } from "@/lib/database/permissions";

/**
 * DELETE /api/admin/permissions/[id]
 * Revoke a permission grant. Admin only. Idempotent.
 */
export const DELETE = withCaller(
	async (_request, _caller, ctx: RouteContext<"/api/admin/permissions/[id]">) => {
		const { id } = await ctx.params;
		await removeGrant(id);
		return NextResponse.json({ success: true });
	},
	{ admin: true },
);
