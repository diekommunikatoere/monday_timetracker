import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ get: vi.fn(), listen: vi.fn() }));
vi.mock("@/lib/monday-browser-sdk", () => ({ getMondaySdk: () => sdk }));

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({
	api: { post },
	ApiError: class ApiError extends Error {},
}));

const prime = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/supabase/realtime-auth", () => ({ realtimeAuth: { prime } }));

import { useMondayStore } from "./mondayStore";
import { useUserStore } from "./userStore";

const context = { data: { user: { id: "1", isAdmin: false }, account: { id: "9" }, theme: "light" } };

beforeEach(() => {
	sdk.get.mockReset();
	post.mockReset();
	prime.mockClear();
	useMondayStore.setState({ sessionToken: null, latestSessionToken: null, realtimeReady: false, isInitialized: false, error: null, isListenerSetup: true });
	useUserStore.setState({ supabaseUser: null } as never);
});

describe("refreshSessionToken", () => {
	it("updates latestSessionToken only, never the reactive sessionToken", async () => {
		useMondayStore.setState({ sessionToken: "boot" });
		sdk.get.mockResolvedValue({ data: "fresh" });
		await useMondayStore.getState().refreshSessionToken();
		expect(useMondayStore.getState()).toMatchObject({ sessionToken: "boot", latestSessionToken: "fresh" });
	});

	it("ignores an empty token", async () => {
		useMondayStore.setState({ latestSessionToken: "kept" });
		sdk.get.mockResolvedValue({ data: "" });
		await useMondayStore.getState().refreshSessionToken();
		expect(useMondayStore.getState().latestSessionToken).toBe("kept");
	});

	it("is single-flight", async () => {
		let resolve!: (v: unknown) => void;
		sdk.get.mockReturnValue(new Promise((r) => (resolve = r)));
		const a = useMondayStore.getState().refreshSessionToken();
		const b = useMondayStore.getState().refreshSessionToken();
		resolve({ data: "t" });
		await Promise.all([a, b]);
		expect(sdk.get).toHaveBeenCalledTimes(1);
	});
});

describe("initializeMondayContext", () => {
	it("resets latestSessionToken, primes Realtime, then sets realtimeReady before supabaseUser", async () => {
		useMondayStore.setState({ latestSessionToken: "stale" });
		sdk.get.mockImplementation(async (what: string) => (what === "context" ? context : { data: "session" }));
		const order: string[] = [];
		prime.mockImplementation(async () => {
			order.push(`prime:${useMondayStore.getState().realtimeReady}`);
		});
		const unsub = useUserStore.subscribe((s) => {
			if (s.supabaseUser) order.push(`user:${useMondayStore.getState().realtimeReady}`);
		});
		post.mockResolvedValue({ userProfile: { id: "p1" }, permissions: [], mondayUser: {}, realtime: { token: "rt", expiresIn: 3600 } });

		await useMondayStore.getState().initializeMondayContext();
		unsub();

		expect(prime).toHaveBeenCalledWith("rt", 3600);
		expect(useMondayStore.getState()).toMatchObject({ sessionToken: "session", latestSessionToken: null, realtimeReady: true });
		expect(order[0]).toBe("prime:false");
		expect(order).toContain("user:true");
		expect(order).not.toContain("user:false");
	});

	it("does not stall boot when the prime hangs", async () => {
		vi.useFakeTimers();
		try {
			sdk.get.mockImplementation(async (what: string) => (what === "context" ? context : { data: "session" }));
			prime.mockImplementation(() => new Promise(() => {}));
			post.mockResolvedValue({ userProfile: { id: "p1" }, permissions: [], mondayUser: {}, realtime: { token: "rt", expiresIn: 3600 } });
			const boot = useMondayStore.getState().initializeMondayContext();
			await vi.advanceTimersByTimeAsync(3000);
			await boot;
			expect(useMondayStore.getState().realtimeReady).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it("sets realtimeReady without a realtime token, and on boot errors", async () => {
		sdk.get.mockImplementation(async (what: string) => (what === "context" ? context : { data: "session" }));
		post.mockResolvedValue({ userProfile: { id: "p1" }, permissions: [], mondayUser: {} });
		await useMondayStore.getState().initializeMondayContext();
		expect(prime).not.toHaveBeenCalled();
		expect(useMondayStore.getState().realtimeReady).toBe(true);

		useMondayStore.setState({ isInitialized: false, realtimeReady: false });
		post.mockRejectedValue(new Error("boom"));
		await useMondayStore.getState().initializeMondayContext();
		expect(useMondayStore.getState()).toMatchObject({ realtimeReady: true, error: "boom" });
	});
});
