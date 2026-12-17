// lib/database/profile-updates.ts
// Pure diff for the boot-time `user_profiles` refresh in `findOrCreateUserByMondayId`.
// Kept free of Supabase imports so it can be unit-tested in the node environment.

import type { Database } from "@/types/database";

type UserProfile = Database["public"]["Tables"]["user_profiles"]["Row"];

/** Latest monday data for a user. Falsy / `undefined` values mean "monday gave nothing" and never clear a stored field. */
export interface IncomingProfile {
	email?: string;
	name?: string;
	teamIds?: string[];
	photoUrls?: unknown;
	isAdmin?: boolean;
}

/** The subset of `user_profiles` columns the boot refresh may change. */
export type ProfileFieldUpdates = Partial<Pick<UserProfile, "email" | "name" | "team_ids" | "photo_urls" | "is_admin">>;

/** Key-order-insensitive deep equality for JSON values (jsonb does not preserve key order). */
function jsonEqual(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	if (Array.isArray(a)) {
		const arrB = b as unknown[];
		return a.length === arrB.length && a.every((v, i) => jsonEqual(v, arrB[i]));
	}
	const objA = a as Record<string, unknown>;
	const objB = b as Record<string, unknown>;
	const keysA = Object.keys(objA);
	return keysA.length === Object.keys(objB).length && keysA.every((k) => k in objB && jsonEqual(objA[k], objB[k]));
}

function stringArraysEqual(a: unknown[] | null | undefined, b: unknown[]): boolean {
	if (!a) return false;
	return a.length === b.length && a.every((v, i) => String(v) === String(b[i]));
}

/**
 * Fields from `incoming` that differ from `existing`, using the same truthy guards
 * as the original unconditional update (an empty monday email/name/photo never
 * clears the stored value; `isAdmin` only counts when defined).
 *
 * An empty result means the row is already current and no write is needed.
 */
export function diffProfileUpdates(existing: UserProfile, incoming: IncomingProfile): ProfileFieldUpdates {
	const updates: ProfileFieldUpdates = {};

	if (incoming.email && incoming.email !== existing.email) updates.email = incoming.email;
	if (incoming.name && incoming.name !== existing.name) updates.name = incoming.name;
	if (incoming.teamIds && !stringArraysEqual(existing.team_ids, incoming.teamIds)) updates.team_ids = incoming.teamIds;
	if (incoming.photoUrls && !jsonEqual(existing.photo_urls, incoming.photoUrls)) updates.photo_urls = incoming.photoUrls as UserProfile["photo_urls"];
	if (incoming.isAdmin !== undefined && incoming.isAdmin !== existing.is_admin) updates.is_admin = incoming.isAdmin;

	return updates;
}
