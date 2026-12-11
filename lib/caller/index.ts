import { getEffectivePermissions } from "@/lib/database/permissions";
import { getUserProfileByMondayId } from "@/lib/database/users";
import { verifyMondayJwt } from "@/lib/monday-auth";

import { createWithCaller } from "./caller";

export type { Caller } from "./caller";

export const withCaller = createWithCaller({
	verifySession: verifyMondayJwt,
	findProfile: getUserProfileByMondayId,
	effectivePermissions: getEffectivePermissions,
});
