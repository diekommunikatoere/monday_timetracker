// lib/supabase/realtime-token.ts
// Pure ES256 signer for the per-user Supabase Realtime JWT. No env, Next or
// server-only imports, so it can be unit-tested directly. The wired, env-reading
// entry point is `mintRealtimeToken` in ./realtime-token.server.ts.

import { createPrivateKey, type JsonWebKey } from "node:crypto";

import jwt from "jsonwebtoken";

/** Lifetime of a minted Realtime token, in seconds. */
export const REALTIME_TOKEN_TTL_SECONDS = 3600;

/** A private P-256 JWK as stored in `SUPABASE_JWT_SIGNING_KEY` (single object, including `kid` and `d`). */
export type SigningJwk = JsonWebKey & { kty: "EC"; crv: "P-256"; d: string; kid: string };

/**
 * Identity the token carries. `profileId` becomes `sub`; `accountId` becomes the
 * `account_id` claim that the `time_entry_select_same_account` RLS policy compares
 * against `user_profiles.monday_account_id`, so pass that exact value.
 */
export interface RealtimeTokenSubject {
	profileId: string;
	accountId: string;
}

/**
 * A minted token plus its lifetime. `expiresIn` is relative (seconds) so a skewed
 * client clock cannot cause refetch loops.
 */
export interface RealtimeToken {
	token: string;
	expiresIn: number;
}

/**
 * Parse and validate the signing key env value. Throws a descriptive error that
 * never includes the value itself.
 *
 * @param raw - The raw `SUPABASE_JWT_SIGNING_KEY` value.
 */
export function parseSigningJwk(raw: string | undefined): SigningJwk {
	if (!raw || !raw.trim()) {
		throw new Error("SUPABASE_JWT_SIGNING_KEY is not set");
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw new Error("SUPABASE_JWT_SIGNING_KEY is not JSON: expected a single private JWK object (a key ID alone cannot sign)");
	}

	if (Array.isArray(parsed)) {
		throw new Error("SUPABASE_JWT_SIGNING_KEY is a JSON array: store its single JWK object, not the array");
	}
	if (!parsed || typeof parsed !== "object") {
		throw new Error("SUPABASE_JWT_SIGNING_KEY is not a JWK object");
	}

	const jwk = parsed as Record<string, unknown>;
	if (jwk.kty !== "EC" || jwk.crv !== "P-256") {
		throw new Error("SUPABASE_JWT_SIGNING_KEY must be an ES256 key (kty EC, crv P-256)");
	}
	if (typeof jwk.d !== "string" || !jwk.d) {
		throw new Error("SUPABASE_JWT_SIGNING_KEY has no private part (d): the public key cannot sign");
	}
	if (typeof jwk.kid !== "string" || !jwk.kid) {
		throw new Error("SUPABASE_JWT_SIGNING_KEY has no kid: Supabase needs it to pick the verification key");
	}

	return jwk as SigningJwk;
}

/**
 * Sign a Realtime JWT for one user.
 *
 * Claims: `sub` (profile id), `role` and `aud` (`authenticated`), `account_id`,
 * `iat`, `exp` (`iat` + {@link REALTIME_TOKEN_TTL_SECONDS}). Header: `alg` ES256,
 * `kid` from the JWK.
 *
 * @param jwk        - The private signing key, see {@link parseSigningJwk}.
 * @param subject    - Whose token this is.
 * @param nowSeconds - Current time in epoch seconds (injected for tests).
 */
export function signRealtimeToken(jwk: SigningJwk, subject: RealtimeTokenSubject, nowSeconds: number = Math.floor(Date.now() / 1000)): RealtimeToken {
	const key = createPrivateKey({ key: jwk, format: "jwk" });
	const token = jwt.sign(
		{
			sub: subject.profileId,
			role: "authenticated",
			aud: "authenticated",
			account_id: subject.accountId,
			iat: nowSeconds,
			exp: nowSeconds + REALTIME_TOKEN_TTL_SECONDS,
		},
		key,
		{ algorithm: "ES256", keyid: jwk.kid },
	);
	return { token, expiresIn: REALTIME_TOKEN_TTL_SECONDS };
}
