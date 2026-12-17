// lib/supabase/realtime-token.server.ts
// Wired Realtime token minting: reads SUPABASE_JWT_SIGNING_KEY lazily (on first
// call, never at import, so a missing env var cannot break imports or the build).
// The key can mint service_role tokens too: server-only, never logged.
import "server-only";
import { parseSigningJwk, signRealtimeToken, type RealtimeToken, type RealtimeTokenSubject, type SigningJwk } from "./realtime-token";

let cached: { raw: string; jwk: SigningJwk } | null = null;

function signingKey(): SigningJwk {
	const raw = process.env.SUPABASE_JWT_SIGNING_KEY;
	if (cached && cached.raw === raw) return cached.jwk;
	const jwk = parseSigningJwk(raw);
	cached = { raw: raw!, jwk };
	return jwk;
}

/**
 * Mint a short-lived Realtime JWT for a user. Pass `profile.id` and
 * `profile.monday_account_id`, the exact value the RLS policy compares.
 *
 * @throws Error with a value-free message if the signing key is missing or invalid.
 */
export function mintRealtimeToken(subject: RealtimeTokenSubject): RealtimeToken {
	return signRealtimeToken(signingKey(), subject);
}
