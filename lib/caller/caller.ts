import { NextResponse } from "next/server";

import { HttpError, toErrorResponse } from "@/lib/http-error";

import type { MondaySession } from "@/lib/monday-auth";
import type { PermissionKey } from "@/lib/permissions/keys";
import type { Database } from "@/types/database";
import type { NextRequest } from "next/server";

type UserProfile = Database["public"]["Tables"]["user_profiles"]["Row"];

export interface Caller {
	readonly mondayUserId: string;
	readonly accountId: string;
	readonly isAdmin: boolean;
	profile(): Promise<UserProfile>;
	can(key: PermissionKey): Promise<boolean>;
}

export function createWithCaller(deps: {
	verifySession(authorizationHeader: string): MondaySession;
	findProfile(mondayUserId: string): Promise<UserProfile | null>;
	effectivePermissions(profile: UserProfile, isAdmin: boolean): Promise<PermissionKey[]>;
}): <Ctx = unknown>(handler: (request: NextRequest, caller: Caller, ctx: Ctx) => Promise<Response>, options?: { admin?: boolean }) => (request: NextRequest, ctx: Ctx) => Promise<Response> {
	return function withCaller<Ctx = unknown>(handler: (request: NextRequest, caller: Caller, ctx: Ctx) => Promise<Response>, options?: { admin?: boolean }) {
		return async function routeHandler(request: NextRequest, ctx: Ctx): Promise<Response> {
			const authHeader = request.headers.get("authorization");
			if (!authHeader) {
				return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
			}

			const session = deps.verifySession(authHeader);
			if (!session.isValid) {
				return NextResponse.json({ error: "Ungültige Sitzung" }, { status: 401 });
			}

			if (options?.admin && !session.isAdmin) {
				return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
			}

			let rawProfilePromise: Promise<UserProfile | null> | null = null;
			let permissionsPromise: Promise<PermissionKey[]> | null = null;

			const loadProfile = (): Promise<UserProfile | null> => {
				if (!rawProfilePromise) {
					rawProfilePromise = deps.findProfile(session.userId);
				}
				return rawProfilePromise;
			};

			const caller: Caller = {
				mondayUserId: session.userId,
				accountId: session.accountId,
				isAdmin: session.isAdmin,
				async profile(): Promise<UserProfile> {
					const found = await loadProfile();
					if (!found) {
						throw new HttpError(404, "Benutzer nicht gefunden");
					}
					return found;
				},
				async can(key: PermissionKey): Promise<boolean> {
					if (session.isAdmin) return true;
					if (!permissionsPromise) {
						permissionsPromise = loadProfile().then((found) => (found ? deps.effectivePermissions(found, false) : []));
					}
					const permissions = await permissionsPromise;
					return permissions.includes(key);
				},
			};

			try {
				return await handler(request, caller, ctx);
			} catch (err) {
				return toErrorResponse(err);
			}
		};
	};
}
