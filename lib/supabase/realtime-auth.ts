// lib/supabase/realtime-auth.ts
// Browser-side provider for the server-minted Supabase Realtime JWT.
//
// `createRealtimeTokenProvider` is a pure factory (unit-tested with a fake fetch
// and clock). The wired `realtimeAuth` instance below has NO static imports of the
// api-client, the stores or lib/supabase/client.ts: that would create an import
// cycle (client.ts -> realtime-auth -> stores -> api-client -> mondayStore) and
// touch the session token at module load. It loads them with `import()` on the
// fetch path only.

/** Refresh when less than this much validity is left. */
export const REFRESH_MARGIN_MS = 5 * 60 * 1000;
/** After a failed fetch, wait this long before trying again (the cached token keeps being served). */
export const FAILURE_BACKOFF_MS = 60 * 1000;
/** Abort a token fetch after this long, so a hung route cannot block channel creation. */
export const FETCH_TIMEOUT_MS = 10 * 1000;

/** A fetched token and its relative lifetime in seconds. */
export interface FetchedRealtimeToken {
	token: string;
	expiresIn: number;
}

/** Thrown by `fetchToken` for a non-OK response. `status` 401 triggers one session refresh + retry. */
export class RealtimeTokenFetchError extends Error {
	constructor(readonly status: number) {
		super(`Realtime token request failed (${status})`);
		this.name = "RealtimeTokenFetchError";
	}
}

export interface RealtimeTokenProviderDeps {
	/** Fetch a fresh token. Resolves `null` when there is no session yet; throws {@link RealtimeTokenFetchError} on HTTP errors. */
	fetchToken: () => Promise<FetchedRealtimeToken | null>;
	/** Refresh the monday session token (called once after a 401, before the single retry). */
	refreshSession: () => Promise<void>;
	/** Current time in ms. */
	now: () => number;
}

export interface TokenChange {
	prev: string | null;
	next: string | null;
}

export interface RealtimeTokenProvider {
	/**
	 * The token to send to Realtime, or `null` when there is none (supabase-js then
	 * falls back to the publishable key). Returns a still-valid cached token at once
	 * (refreshing in the background when it is close to expiry); awaits only when the
	 * cache is empty or expired.
	 */
	get(): Promise<string | null>;
	/** Seed the cache (from the boot response), clear any backoff or in-flight fetch, and await the `onPrime` listeners. */
	prime(token: string, expiresIn: number): Promise<void>;
	/** Listener run (and awaited) on every `prime`. Returns an unsubscribe function. */
	onPrime(listener: () => void | Promise<void>): () => void;
	/** Listener fired with `{ prev, next }` whenever the cached token changes. Returns an unsubscribe function. */
	onTokenChange(listener: (change: TokenChange) => void): () => void;
}

/**
 * Create a Realtime token provider: cache, single-flight fetch, refresh before
 * expiry, one session refresh + retry on 401, and a {@link FAILURE_BACKOFF_MS}
 * backoff on other failures.
 */
export function createRealtimeTokenProvider({ fetchToken, refreshSession, now }: RealtimeTokenProviderDeps): RealtimeTokenProvider {
	let cache: { token: string; expiresAt: number } | null = null;
	let inflight: Promise<string | null> | null = null;
	let backoffUntil = 0;
	// Bumped by prime(): a fetch started before it must not overwrite the primed token.
	let generation = 0;
	const primeListeners = new Set<() => void | Promise<void>>();
	const changeListeners = new Set<(change: TokenChange) => void>();

	const setCache = (token: string, expiresIn: number) => {
		const prev = cache?.token ?? null;
		cache = { token, expiresAt: now() + expiresIn * 1000 };
		if (prev !== token) {
			for (const listener of changeListeners) {
				try {
					listener({ prev, next: token });
				} catch (err) {
					console.error("[realtimeAuth] token change listener failed:", err);
				}
			}
		}
	};

	const validToken = (): string | null => (cache && cache.expiresAt > now() ? cache.token : null);

	const refresh = (): Promise<string | null> => {
		if (inflight) return inflight;
		const gen = generation;
		const run = (async () => {
			try {
				let result: FetchedRealtimeToken | null;
				try {
					result = await fetchToken();
				} catch (err) {
					if (!(err instanceof RealtimeTokenFetchError && err.status === 401)) throw err;
					await refreshSession();
					result = await fetchToken();
				}
				if (gen !== generation) return validToken();
				if (!result) return validToken();
				setCache(result.token, result.expiresIn);
				backoffUntil = 0;
				return result.token;
			} catch (err) {
				if (gen === generation) backoffUntil = now() + FAILURE_BACKOFF_MS;
				throw err;
			} finally {
				if (inflight === run) inflight = null;
			}
		})();
		inflight = run;
		return run;
	};

	return {
		async get() {
			const t = now();
			if (cache && cache.expiresAt > t) {
				if (cache.expiresAt - t < REFRESH_MARGIN_MS && t >= backoffUntil && !inflight) {
					refresh().catch((err) => console.warn("[realtimeAuth] background refresh failed:", err));
				}
				return cache.token;
			}
			if (t < backoffUntil) return null;
			try {
				return await refresh();
			} catch (err) {
				console.warn("[realtimeAuth] token fetch failed:", err);
				return null;
			}
		},

		async prime(token, expiresIn) {
			generation++;
			inflight = null;
			backoffUntil = 0;
			setCache(token, expiresIn);
			await Promise.all(
				[...primeListeners].map(async (listener) => {
					try {
						await listener();
					} catch (err) {
						console.error("[realtimeAuth] prime listener failed:", err);
					}
				}),
			);
		},

		onPrime(listener) {
			primeListeners.add(listener);
			return () => primeListeners.delete(listener);
		},

		onTokenChange(listener) {
			changeListeners.add(listener);
			return () => changeListeners.delete(listener);
		},
	};
}

/** The app's Realtime token provider. See the module comment for why it imports lazily. */
export const realtimeAuth = createRealtimeTokenProvider({
	now: () => Date.now(),

	fetchToken: async () => {
		const { useMondayStore } = await import("@/stores/mondayStore");
		const state = useMondayStore.getState();
		const sessionToken = state.latestSessionToken ?? state.sessionToken;
		if (!sessionToken) return null;

		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
		try {
			const response = await fetch("/api/auth/realtime-token", {
				headers: { Authorization: `Bearer ${sessionToken}` },
				cache: "no-store",
				signal: controller.signal,
			});
			if (!response.ok) throw new RealtimeTokenFetchError(response.status);
			const body = (await response.json()) as Partial<FetchedRealtimeToken>;
			if (typeof body.token !== "string" || typeof body.expiresIn !== "number") {
				throw new Error("Malformed realtime token response");
			}
			return { token: body.token, expiresIn: body.expiresIn };
		} finally {
			clearTimeout(timer);
		}
	},

	refreshSession: async () => {
		const { useMondayStore } = await import("@/stores/mondayStore");
		await useMondayStore.getState().refreshSessionToken();
	},
});
