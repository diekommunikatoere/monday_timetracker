// lib/supabase/resilient-channel.ts
// Wired resilient Realtime channels: the pure factory from ./realtime-channel.ts
// bound to the browser Supabase client, the page visibility and the Realtime token
// provider. Every Realtime subscriber uses `subscribeResilient` instead of
// `supabase.channel(...).subscribe()`.

import { supabase } from "./client";
import { realtimeAuth } from "./realtime-auth";
import { createResilientChannel, type ResilientChannel, type ResilientChannelEnv, type ResilientChannelOptions } from "./realtime-channel";

import type { RealtimeChannel } from "@supabase/supabase-js";

const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ?? "";

/** Bound for `ensureAuth()`: on timeout, join anyway and rely on the anon-join recreate. */
const ENSURE_AUTH_TIMEOUT_MS = 5000;

const authListeners = new Set<(token: string | null) => void>();
const emitAuthChange = () => {
	const token = supabase.realtime.accessTokenValue;
	for (const listener of authListeners) listener(token);
};

let authInflight: Promise<void> | null = null;

/**
 * Bring `supabase.realtime.accessTokenValue` up to date, single-flight. realtime-js
 * drops the result of an older `setAuth()` when a newer one starts, so check the
 * value against the provider afterwards and retry once on mismatch. Never throws;
 * bounded to {@link ENSURE_AUTH_TIMEOUT_MS}. Afterwards, channels that joined as
 * anon are swept (recreated) if a JWT is now in place.
 */
function ensureAuth(): Promise<void> {
	if (authInflight) return authInflight;
	const run = (async () => {
		const sync = async () => {
			await supabase.realtime.setAuth();
			const expected = (await realtimeAuth.get()) ?? publishableKey;
			if (supabase.realtime.accessTokenValue !== expected) await supabase.realtime.setAuth();
		};
		let timer: ReturnType<typeof setTimeout> | undefined;
		try {
			await Promise.race([sync(), new Promise<void>((resolve) => (timer = setTimeout(resolve, ENSURE_AUTH_TIMEOUT_MS)))]);
		} catch (err) {
			console.warn("[realtime] setAuth failed:", err);
		} finally {
			clearTimeout(timer);
			authInflight = null;
		}
		emitAuthChange();
	})();
	authInflight = run;
	return run;
}

// After boot primes the token (client.ts runs setAuth on prime too) and whenever
// the token changes, re-sync auth; the sweep then recreates anon-joined channels.
realtimeAuth.onPrime(() => ensureAuth());
realtimeAuth.onTokenChange(() => void ensureAuth());

const env: ResilientChannelEnv<RealtimeChannel> = {
	client: supabase as unknown as ResilientChannelEnv<RealtimeChannel>["client"],
	publishableKey,
	ensureAuth,
	onAuthChange: (listener) => {
		authListeners.add(listener);
		return () => authListeners.delete(listener);
	},
	onVisible: (listener) => {
		if (typeof document === "undefined") return () => {};
		const handler = () => {
			if (document.visibilityState === "visible") listener();
		};
		document.addEventListener("visibilitychange", handler);
		return () => document.removeEventListener("visibilitychange", handler);
	},
	timers: {
		setTimeout: (fn, ms) => setTimeout(fn, ms),
		clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
	},
	log: (message, detail) => console.warn(`[realtime] ${message}`, detail ?? ""),
};

/**
 * Create a self-healing Realtime channel on the browser client. Add bindings in
 * `bind`; call `dispose()` on unmount. See {@link createResilientChannel}.
 */
export function subscribeResilient(options: ResilientChannelOptions<RealtimeChannel>): ResilientChannel<RealtimeChannel> {
	return createResilientChannel(env, options);
}
