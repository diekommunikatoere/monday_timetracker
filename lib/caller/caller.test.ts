import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { HttpError } from "@/lib/http-error";
import { PERMISSIONS } from "@/lib/permissions/keys";

import { createWithCaller } from "./caller";

import type { MondaySession } from "@/lib/monday-auth";
import type { PermissionKey } from "@/lib/permissions/keys";
import type { Database } from "@/types/database";

type UserProfile = Database["public"]["Tables"]["user_profiles"]["Row"];

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		id: "profile-1",
		monday_user_id: "1001",
		monday_account_id: "acc-1",
		name: "Ada Lovelace",
		email: "ada@example.com",
		photo_urls: null,
		team_ids: [],
		is_active: true,
		is_admin: false,
		theme: null,
		created_at: "2026-01-01T00:00:00.000Z",
		updated_at: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

function makeRequest(authorization?: string): NextRequest {
	const headers = new Headers();
	if (authorization !== undefined) {
		headers.set("authorization", authorization);
	}
	return new NextRequest("http://localhost/api/test", { headers });
}

function makeHarness(
	overrides: {
		session?: MondaySession;
		profile?: UserProfile | null;
		permissions?: PermissionKey[];
	} = {},
) {
	const session: MondaySession = overrides.session ?? {
		userId: "1001",
		accountId: "acc-1",
		isAdmin: false,
		isValid: true,
	};
	const profile = overrides.profile === undefined ? makeProfile() : overrides.profile;
	const permissions = overrides.permissions ?? [];

	const verifySession = vi.fn(() => session);
	const findProfile = vi.fn(async () => profile);
	const effectivePermissions = vi.fn(async () => permissions);

	const withCaller = createWithCaller({ verifySession, findProfile, effectivePermissions });

	return { withCaller, verifySession, findProfile, effectivePermissions };
}

describe("createWithCaller", () => {
	it("returns 401 and does not call the handler when Authorization header is missing", async () => {
		const { withCaller, verifySession } = makeHarness();
		const handler = vi.fn(async () => NextResponse.json({ ok: true }));

		const route = withCaller(handler);
		const res = await route(makeRequest(), undefined);

		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ error: "Nicht autorisiert" });
		expect(verifySession).not.toHaveBeenCalled();
		expect(handler).not.toHaveBeenCalled();
	});

	it("returns 401 when session is invalid", async () => {
		const { withCaller } = makeHarness({
			session: { userId: "", accountId: "", isAdmin: false, isValid: false },
		});
		const handler = vi.fn(async () => NextResponse.json({ ok: true }));

		const route = withCaller(handler);
		const res = await route(makeRequest("Bearer bad"), undefined);

		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ error: "Ungültige Sitzung" });
		expect(handler).not.toHaveBeenCalled();
	});

	describe("{ admin: true }", () => {
		it("returns 403 for a non-admin caller", async () => {
			const { withCaller } = makeHarness({
				session: { userId: "1001", accountId: "acc-1", isAdmin: false, isValid: true },
			});
			const handler = vi.fn(async () => NextResponse.json({ ok: true }));

			const route = withCaller(handler, { admin: true });
			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(403);
			expect(await res.json()).toEqual({ error: "Keine Berechtigung" });
			expect(handler).not.toHaveBeenCalled();
		});

		it("runs the handler for an admin caller", async () => {
			const { withCaller } = makeHarness({
				session: { userId: "1001", accountId: "acc-1", isAdmin: true, isValid: true },
			});
			const route = withCaller(
				async (_req, caller) =>
					NextResponse.json({
						mondayUserId: caller.mondayUserId,
						accountId: caller.accountId,
						isAdmin: caller.isAdmin,
					}),
				{ admin: true },
			);

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({
				mondayUserId: "1001",
				accountId: "acc-1",
				isAdmin: true,
			});
		});
	});

	describe("caller.profile()", () => {
		it("responds 404 when the profile is missing", async () => {
			const { withCaller } = makeHarness({ profile: null });
			const route = withCaller(async (_req, caller) => {
				await caller.profile();
				return NextResponse.json({ ok: true });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(404);
			expect(await res.json()).toEqual({ error: "Benutzer nicht gefunden" });
		});

		it("memoizes concurrent profile() calls so findProfile runs once", async () => {
			const profile = makeProfile({ id: "profile-memo" });
			const { withCaller, findProfile } = makeHarness({ profile });
			const route = withCaller(async (_req, caller) => {
				const [a, b] = await Promise.all([caller.profile(), caller.profile()]);
				return NextResponse.json({ same: a === b, id: a.id });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ same: true, id: "profile-memo" });
			expect(findProfile).toHaveBeenCalledTimes(1);
		});
	});

	describe("caller.can()", () => {
		it("returns true for an admin without looking up profile or permissions", async () => {
			const { withCaller, findProfile, effectivePermissions } = makeHarness({
				session: { userId: "1001", accountId: "acc-1", isAdmin: true, isValid: true },
			});
			const route = withCaller(async (_req, caller) => {
				const allowed = await caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES);
				return NextResponse.json({ allowed });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ allowed: true });
			expect(findProfile).not.toHaveBeenCalled();
			expect(effectivePermissions).not.toHaveBeenCalled();
		});

		it("returns true when granted and false when not granted", async () => {
			const { withCaller } = makeHarness({
				permissions: [PERMISSIONS.VIEW_AUSWERTUNG],
			});
			const route = withCaller(async (_req, caller) => {
				const canView = await caller.can(PERMISSIONS.VIEW_AUSWERTUNG);
				const canManage = await caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES);
				return NextResponse.json({ canView, canManage });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ canView: true, canManage: false });
		});

		it("returns false for a non-admin without a profile", async () => {
			const { withCaller, effectivePermissions } = makeHarness({ profile: null });
			const route = withCaller(async (_req, caller) => {
				const allowed = await caller.can(PERMISSIONS.VIEW_AUSWERTUNG);
				return NextResponse.json({ allowed });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ allowed: false });
			expect(effectivePermissions).not.toHaveBeenCalled();
		});

		it("memoizes permission lookups across concurrent calls", async () => {
			const { withCaller, findProfile, effectivePermissions } = makeHarness({
				permissions: [PERMISSIONS.VIEW_AUSWERTUNG],
			});
			const route = withCaller(async (_req, caller) => {
				const results = await Promise.all([caller.can(PERMISSIONS.VIEW_AUSWERTUNG), caller.can(PERMISSIONS.MANAGE_OTHERS_ENTRIES)]);
				return NextResponse.json({ results });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ results: [true, false] });
			expect(findProfile).toHaveBeenCalledTimes(1);
			expect(effectivePermissions).toHaveBeenCalledTimes(1);
		});
	});

	describe("error handling", () => {
		it("maps HttpError with extra fields to its status and merged JSON body", async () => {
			const { withCaller } = makeHarness();
			const route = withCaller(async () => {
				throw new HttpError(409, "x", { message: "y" });
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(409);
			expect(await res.json()).toEqual({ error: "x", message: "y" });
		});

		it("maps a plain error with numeric statusCode to that status", async () => {
			const { withCaller } = makeHarness();
			const route = withCaller(async () => {
				const err = Object.assign(new Error("Ungültige Eingabe"), { statusCode: 400 });
				throw err;
			});

			const res = await route(makeRequest("Bearer token"), undefined);

			expect(res.status).toBe(400);
			expect(await res.json()).toEqual({ error: "Ungültige Eingabe" });
		});

		it("maps unexpected errors to 500 without leaking error.message", async () => {
			const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
			try {
				const { withCaller } = makeHarness();
				const route = withCaller(async () => {
					throw new Error("db boom");
				});

				const res = await route(makeRequest("Bearer token"), undefined);
				const text = await res.text();

				expect(res.status).toBe(500);
				expect(JSON.parse(text)).toEqual({ error: "Interner Serverfehler" });
				expect(text).not.toContain("db boom");
				expect(consoleError).toHaveBeenCalled();
			} finally {
				consoleError.mockRestore();
			}
		});
	});

	it("passes ctx.params through to the handler unchanged", async () => {
		const { withCaller } = makeHarness();
		const route = withCaller(async (_req, _caller, ctx: { params: Promise<{ boardId: string }> }) => {
			const { boardId } = await ctx.params;
			return NextResponse.json({ boardId });
		});

		const res = await route(makeRequest("Bearer token"), {
			params: Promise.resolve({ boardId: "board-42" }),
		});

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ boardId: "board-42" });
	});
});
