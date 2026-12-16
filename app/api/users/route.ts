import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { listAccountUsers } from "@/lib/database/permissions";
import { HttpError } from "@/lib/http-error";
import { PERMISSIONS } from "@/lib/permissions";

/**
 * GET /api/users
 *
 * Users of the caller's monday account (from `user_profiles`, never the monday API), for the
 * user pickers: booking/reassigning time entries and the admin permission grants. Requires
 * `time_entries.manage_others` (monday admins implicitly hold it).
 */
export const GET = withCaller(async (_request, caller) => {
	if (!(await caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES))) {
		throw new HttpError(403, "Keine Berechtigung");
	}

	const users = await listAccountUsers(caller.accountId);
	return NextResponse.json({ success: true, users });
});
