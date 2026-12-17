import { generateKeyPairSync } from "node:crypto";

import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";

import { REALTIME_TOKEN_TTL_SECONDS, parseSigningJwk, signRealtimeToken, type SigningJwk } from "./realtime-token";

function makeKey(kid = "test-kid") {
	const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
	const jwk = { ...privateKey.export({ format: "jwk" }), kid } as SigningJwk;
	return { jwk, publicKey };
}

describe("signRealtimeToken", () => {
	const subject = { profileId: "11111111-1111-1111-1111-111111111111", accountId: "4242" };

	it("signs ES256 with the JWK's kid and the expected claims", () => {
		const { jwk, publicKey } = makeKey("kid-87c0");
		const now = Math.floor(Date.now() / 1000);
		const { token, expiresIn } = signRealtimeToken(jwk, subject, now);

		expect(expiresIn).toBe(REALTIME_TOKEN_TTL_SECONDS);
		const decoded = jwt.decode(token, { complete: true })!;
		expect(decoded.header).toMatchObject({ alg: "ES256", kid: "kid-87c0" });

		const payload = jwt.verify(token, publicKey, { algorithms: ["ES256"], audience: "authenticated" }) as jwt.JwtPayload;
		expect(payload).toMatchObject({ sub: subject.profileId, role: "authenticated", aud: "authenticated", account_id: "4242", iat: now, exp: now + 3600 });
	});

	it("produces a signature that another key does not verify", () => {
		const { jwk } = makeKey();
		const other = makeKey();
		const { token } = signRealtimeToken(jwk, subject);
		expect(() => jwt.verify(token, other.publicKey, { algorithms: ["ES256"] })).toThrow();
	});

	it("is rejected once expired", () => {
		const { jwk, publicKey } = makeKey();
		const { token } = signRealtimeToken(jwk, subject, Math.floor(Date.now() / 1000) - REALTIME_TOKEN_TTL_SECONDS - 10);
		expect(() => jwt.verify(token, publicKey, { algorithms: ["ES256"] })).toThrow(/expired/);
	});
});

describe("parseSigningJwk", () => {
	const { jwk } = makeKey("kid-1");

	it("accepts a single private P-256 JWK", () => {
		expect(parseSigningJwk(JSON.stringify(jwk)).kid).toBe("kid-1");
	});

	it("rejects a missing value", () => {
		expect(() => parseSigningJwk(undefined)).toThrow(/not set/);
		expect(() => parseSigningJwk("  ")).toThrow(/not set/);
	});

	it("rejects a bare key id with a hint", () => {
		expect(() => parseSigningJwk("87c0a1b6-014e-45c4-a489-3c5e2e9c1be3")).toThrow(/key ID alone cannot sign/);
	});

	it("rejects the CLI's array form", () => {
		expect(() => parseSigningJwk(JSON.stringify([jwk]))).toThrow(/array/);
	});

	it("rejects a public key, a wrong curve and a missing kid", () => {
		const { d: _d, ...publicOnly } = jwk;
		expect(() => parseSigningJwk(JSON.stringify(publicOnly))).toThrow(/no private part/);
		expect(() => parseSigningJwk(JSON.stringify({ ...jwk, crv: "P-384" }))).toThrow(/ES256/);
		expect(() => parseSigningJwk(JSON.stringify({ ...jwk, kty: "oct" }))).toThrow(/ES256/);
		const { kid: _kid, ...noKid } = jwk;
		expect(() => parseSigningJwk(JSON.stringify(noKid))).toThrow(/no kid/);
	});

	it("never echoes the value in its errors", () => {
		const secret = JSON.stringify({ ...jwk, crv: "P-384" });
		try {
			parseSigningJwk(secret);
		} catch (err) {
			expect((err as Error).message).not.toContain(jwk.d);
		}
	});
});
