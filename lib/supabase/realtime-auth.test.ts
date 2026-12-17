import { describe, expect, it, vi } from "vitest";

import { FAILURE_BACKOFF_MS, REFRESH_MARGIN_MS, RealtimeTokenFetchError, createRealtimeTokenProvider, type FetchedRealtimeToken } from "./realtime-auth";

function setup(fetchImpl?: () => Promise<FetchedRealtimeToken | null>) {
	let t = 1_000_000;
	let n = 0;
	const fetchToken = vi.fn(fetchImpl ?? (async () => ({ token: `tok-${++n}`, expiresIn: 3600 })));
	const refreshSession = vi.fn(async () => {});
	const provider = createRealtimeTokenProvider({ fetchToken, refreshSession, now: () => t });
	return { provider, fetchToken, refreshSession, advance: (ms: number) => (t += ms) };
}

function deferred<T>() {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe("createRealtimeTokenProvider", () => {
	it("fetches once and serves the cache", async () => {
		const { provider, fetchToken } = setup();
		expect(await provider.get()).toBe("tok-1");
		expect(await provider.get()).toBe("tok-1");
		expect(fetchToken).toHaveBeenCalledTimes(1);
	});

	it("returns null without a session", async () => {
		const { provider } = setup(async () => null);
		expect(await provider.get()).toBeNull();
	});

	it("single-flights concurrent fetches", async () => {
		const d = deferred<FetchedRealtimeToken>();
		const { provider, fetchToken } = setup(() => d.promise);
		const a = provider.get();
		const b = provider.get();
		d.resolve({ token: "x", expiresIn: 3600 });
		expect(await Promise.all([a, b])).toEqual(["x", "x"]);
		expect(fetchToken).toHaveBeenCalledTimes(1);
	});

	it("refreshes in the background near expiry but returns the cached token at once", async () => {
		const { provider, fetchToken, advance } = setup();
		await provider.get();
		advance(3600_000 - REFRESH_MARGIN_MS + 1);
		expect(await provider.get()).toBe("tok-1");
		await vi.waitFor(() => expect(fetchToken).toHaveBeenCalledTimes(2));
		expect(await provider.get()).toBe("tok-2");
	});

	it("awaits a fetch once the token has expired", async () => {
		const { provider, advance } = setup();
		await provider.get();
		advance(3600_000 + 1);
		expect(await provider.get()).toBe("tok-2");
	});

	it("on 401 refreshes the session once and retries", async () => {
		let calls = 0;
		const { provider, refreshSession, fetchToken } = setup(async () => {
			calls++;
			if (calls === 1) throw new RealtimeTokenFetchError(401);
			return { token: "after-refresh", expiresIn: 3600 };
		});
		expect(await provider.get()).toBe("after-refresh");
		expect(refreshSession).toHaveBeenCalledTimes(1);
		expect(fetchToken).toHaveBeenCalledTimes(2);
	});

	it("does not loop on a second 401", async () => {
		const { provider, refreshSession, fetchToken } = setup(async () => {
			throw new RealtimeTokenFetchError(401);
		});
		expect(await provider.get()).toBeNull();
		expect(refreshSession).toHaveBeenCalledTimes(1);
		expect(fetchToken).toHaveBeenCalledTimes(2);
	});

	it("backs off after a failure, serving the cached token meanwhile", async () => {
		let fail = false;
		let n = 0;
		const { provider, fetchToken, advance } = setup(async () => {
			if (fail) throw new RealtimeTokenFetchError(503);
			return { token: `tok-${++n}`, expiresIn: 3600 };
		});
		await provider.get();
		fail = true;
		advance(3600_000 - REFRESH_MARGIN_MS + 1);
		expect(await provider.get()).toBe("tok-1");
		await vi.waitFor(() => expect(fetchToken).toHaveBeenCalledTimes(2));
		// inside the backoff window: no new fetch, cached token still served
		advance(1000);
		expect(await provider.get()).toBe("tok-1");
		expect(fetchToken).toHaveBeenCalledTimes(2);
		// after the backoff: tries again
		fail = false;
		advance(FAILURE_BACKOFF_MS);
		expect(await provider.get()).toBe("tok-1");
		await vi.waitFor(() => expect(fetchToken).toHaveBeenCalledTimes(3));
		expect(await provider.get()).toBe("tok-2");
	});

	it("returns null while backing off with no valid token", async () => {
		const { provider, fetchToken } = setup(async () => {
			throw new RealtimeTokenFetchError(500);
		});
		expect(await provider.get()).toBeNull();
		expect(await provider.get()).toBeNull();
		expect(fetchToken).toHaveBeenCalledTimes(1);
	});

	it("prime sets the cache, clears backoff, awaits listeners and wins over an in-flight fetch", async () => {
		const d = deferred<FetchedRealtimeToken>();
		const { provider } = setup(() => d.promise);
		const pending = provider.get();

		const order: string[] = [];
		provider.onPrime(async () => {
			await Promise.resolve();
			order.push("listener");
		});
		await provider.prime("primed", 3600);
		order.push("after-prime");
		expect(order).toEqual(["listener", "after-prime"]);

		d.resolve({ token: "stale-fetch", expiresIn: 3600 });
		await pending;
		expect(await provider.get()).toBe("primed");
	});

	it("fires onTokenChange with prev/next only on real changes", async () => {
		const { provider } = setup(async () => ({ token: "same", expiresIn: 3600 }));
		const changes: unknown[] = [];
		const off = provider.onTokenChange((c) => changes.push(c));
		await provider.prime("a", 3600);
		await provider.prime("a", 3600);
		await provider.prime("b", 3600);
		off();
		await provider.prime("c", 3600);
		expect(changes).toEqual([
			{ prev: null, next: "a" },
			{ prev: "a", next: "b" },
		]);
	});
});
