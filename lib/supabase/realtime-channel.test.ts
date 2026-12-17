import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BACKOFF_MS, createResilientChannel, type ChannelStatus, type ResilientChannelEnv, type ResilientChannelOptions } from "./realtime-channel";

const PK = "publishable-key";

class FakeChannel {
	state = "closed";
	callback: ((status: ChannelStatus, err?: Error) => void) | null = null;
	bindings: string[] = [];
	constructor(
		readonly subTopic: string,
		readonly params: Record<string, unknown> | undefined,
	) {}
	on(event: string) {
		this.bindings.push(event);
		return this;
	}
	subscribe(callback: (status: ChannelStatus, err?: Error) => void) {
		this.callback = callback;
		this.state = "joining";
		return this;
	}
	emit(status: ChannelStatus) {
		if (status === "SUBSCRIBED") this.state = "joined";
		else if (status === "CLOSED") this.state = "closed";
		else this.state = "errored";
		this.callback?.(status);
	}
}

class FakeClient {
	channels: FakeChannel[] = [];
	created: FakeChannel[] = [];
	connected = true;
	/** When set, removal leaves the channel registered ("leaving") until `finishLeaving()`. */
	slowRemoval = false;
	leaving: FakeChannel[] = [];
	realtime = {
		accessTokenValue: PK as string | null,
		isConnected: () => this.connected,
	};
	channel(name: string, params?: Record<string, unknown>) {
		const existing = this.channels.find((c) => c.subTopic === name);
		if (existing) return existing;
		const ch = new FakeChannel(name, params);
		this.channels.push(ch);
		this.created.push(ch);
		return ch;
	}
	async removeChannel(ch: FakeChannel) {
		await Promise.resolve();
		if (this.slowRemoval) {
			ch.state = "leaving";
			this.leaving.push(ch);
			return "ok";
		}
		this.channels = this.channels.filter((c) => c !== ch);
		ch.emit("CLOSED");
		return "ok";
	}
	finishLeaving() {
		for (const ch of this.leaving) {
			this.channels = this.channels.filter((c) => c !== ch);
			ch.emit("CLOSED");
		}
		this.leaving = [];
	}
	getChannels() {
		return [...this.channels];
	}
}

function setup(overrides: Partial<ResilientChannelEnv<FakeChannel>> = {}) {
	const client = new FakeClient();
	const authListeners = new Set<(token: string | null) => void>();
	const visibleListeners = new Set<() => void>();
	const env: ResilientChannelEnv<FakeChannel> = {
		client,
		publishableKey: PK,
		ensureAuth: async () => {},
		onAuthChange: (l) => {
			authListeners.add(l);
			return () => authListeners.delete(l);
		},
		onVisible: (l) => {
			visibleListeners.add(l);
			return () => visibleListeners.delete(l);
		},
		timers: { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
		...overrides,
	};
	const make = (opts: Partial<ResilientChannelOptions<FakeChannel>> = {}) =>
		createResilientChannel(env, {
			topic: "topic",
			bind: (ch) => {
				ch.on("postgres_changes");
			},
			...opts,
		});
	return {
		client,
		make,
		fireAuth: (token: string | null) => authListeners.forEach((l) => l(token)),
		fireVisible: () => visibleListeners.forEach((l) => l()),
	};
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("createResilientChannel", () => {
	it("creates, binds and subscribes a channel with a unique topic", async () => {
		const { client, make } = setup();
		const h = make();
		await flush();
		expect(client.channels).toHaveLength(1);
		const ch = h.current()!;
		expect(ch.subTopic).toMatch(/^topic:\d+:\d+$/);
		expect(ch.bindings).toEqual(["postgres_changes"]);
		expect(ch.state).toBe("joining");
	});

	it("recreates after a server CLOSED", async () => {
		const { client, make } = setup();
		const h = make();
		await flush();
		const first = h.current()!;
		first.emit("SUBSCRIBED");
		first.emit("CLOSED");
		await flush();
		expect(client.created).toHaveLength(2);
		expect(client.channels).toEqual([h.current()]);
		expect(h.current()).not.toBe(first);
	});

	it("leaves exactly one channel when CLOSED and a token change arrive together", async () => {
		const { client, make, fireAuth } = setup();
		const h = make();
		await flush();
		h.current()!.emit("SUBSCRIBED");
		client.realtime.accessTokenValue = "jwt";
		h.current()!.emit("CLOSED");
		fireAuth("jwt");
		await flush();
		expect(client.channels).toHaveLength(1);
		expect(client.created).toHaveLength(2);
		expect(client.channels[0]).toBe(h.current());
	});

	it("leaves no channel when disposed during an in-flight recreate", async () => {
		let release!: () => void;
		let gate: Promise<void> = Promise.resolve();
		const { client, make } = setup({ ensureAuth: () => gate });
		const h = make();
		await flush();
		h.current()!.emit("SUBSCRIBED");

		gate = new Promise<void>((r) => (release = r));
		h.recreate();
		await flush();
		h.dispose();
		release();
		await flush();
		expect(client.channels).toHaveLength(0);
		expect(h.current()).toBeNull();
	});

	it("gives a quick unmount/remount on the same topic a fresh working channel", async () => {
		const { client, make } = setup();
		const a = make({ topic: "same" });
		await flush();
		const old = a.current()!;
		a.dispose();
		const b = make({ topic: "same" });
		await flush();
		const fresh = b.current()!;
		expect(fresh).not.toBe(old);
		expect(fresh.subTopic).not.toBe(old.subTopic);
		expect(fresh.state).toBe("joining");
		expect(client.channels).toEqual([fresh]);
	});

	it("ignores the CLOSED caused by its own removeChannel", async () => {
		const { client, make } = setup();
		const onStatus = vi.fn();
		const h = make({ onStatus });
		await flush();
		h.current()!.emit("SUBSCRIBED");
		h.recreate();
		await flush();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(client.created).toHaveLength(2);
		expect(onStatus.mock.calls.map((c) => c[0])).toEqual(["SUBSCRIBED"]);
	});

	it("does not recreate on CHANNEL_ERROR while disconnected", async () => {
		const { client, make } = setup();
		const h = make();
		await flush();
		h.current()!.emit("SUBSCRIBED");
		client.connected = false;
		h.current()!.emit("CHANNEL_ERROR");
		await vi.advanceTimersByTimeAsync(60_000);
		expect(client.created).toHaveLength(1);
	});

	it("ends with exactly one working channel after a heartbeat-timeout CHANNEL_ERROR while still connected", async () => {
		const { client, make } = setup();
		const h = make();
		await flush();
		h.current()!.emit("SUBSCRIBED");
		h.current()!.emit("CHANNEL_ERROR");
		await flush();
		expect(client.created).toHaveLength(2);
		h.current()!.emit("SUBSCRIBED");
		await vi.advanceTimersByTimeAsync(60_000);
		expect(client.channels).toHaveLength(1);
		expect(h.current()!.state).toBe("joined");
	});

	it("keeps channelParams across a recreate", async () => {
		const params = { config: { presence: { key: "k" } } };
		const { client, make } = setup();
		const h = make({ channelParams: params });
		await flush();
		h.recreate();
		await flush();
		expect(client.created.map((c) => c.params)).toEqual([params, params]);
	});

	it("backs off on repeated failures and SUBSCRIBED of the current channel cancels the backoff", async () => {
		const { client, make } = setup();
		const h = make();
		await flush();
		// never reached SUBSCRIBED: the error waits for the 1st backoff step
		h.current()!.emit("CHANNEL_ERROR");
		await flush();
		expect(client.created).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(BACKOFF_MS[0]);
		expect(client.created).toHaveLength(2);
		// fails again: 2nd step
		h.current()!.emit("CLOSED");
		await vi.advanceTimersByTimeAsync(BACKOFF_MS[0]);
		expect(client.created).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(BACKOFF_MS[1] - BACKOFF_MS[0]);
		expect(client.created).toHaveLength(3);
		// errors again, then phoenix's own rejoin recovers it before the timer fires
		h.current()!.emit("CHANNEL_ERROR");
		await flush();
		h.current()!.emit("SUBSCRIBED");
		await vi.advanceTimersByTimeAsync(60_000);
		expect(client.created).toHaveLength(3);
	});

	it("removes a still-leaving channel on the same fixed topic before creating (presence dispose -> connect)", async () => {
		const { client, make } = setup();
		const a = make({ topic: "entry-edits:1", uniqueTopic: false });
		await flush();
		const old = a.current()!;
		client.slowRemoval = true;
		a.dispose();
		await flush();
		expect(client.channels).toContain(old);

		client.slowRemoval = false;
		const b = make({ topic: "entry-edits:1", uniqueTopic: false });
		await flush();
		client.finishLeaving();
		const fresh = b.current()!;
		expect(fresh).not.toBe(old);
		expect(fresh.subTopic).toBe("entry-edits:1");
		expect(fresh.state).toBe("joining");
		expect(client.channels).toEqual([fresh]);
	});

	it("recreates a channel that joined with the publishable key once a JWT arrives, but not a JWT-joined one", async () => {
		const anon = setup();
		const h1 = anon.make();
		await flush();
		h1.current()!.emit("SUBSCRIBED");
		anon.client.realtime.accessTokenValue = "jwt";
		anon.fireAuth("jwt");
		await flush();
		expect(anon.client.created).toHaveLength(2);

		const authed = setup();
		authed.client.realtime.accessTokenValue = "jwt-1";
		const h2 = authed.make();
		await flush();
		h2.current()!.emit("SUBSCRIBED");
		authed.client.realtime.accessTokenValue = "jwt-2";
		authed.fireAuth("jwt-2");
		await flush();
		expect(authed.client.created).toHaveLength(1);
	});

	it("ignores an auth change that is still anon", async () => {
		const { client, make, fireAuth } = setup();
		const h = make();
		await flush();
		h.current()!.emit("SUBSCRIBED");
		fireAuth(PK);
		fireAuth(null);
		await flush();
		expect(client.created).toHaveLength(1);
	});

	it("recreates on visible only when not joined", async () => {
		const { client, make, fireVisible } = setup();
		const h = make();
		await flush();
		h.current()!.emit("SUBSCRIBED");
		fireVisible();
		await flush();
		expect(client.created).toHaveLength(1);
		client.connected = false;
		h.current()!.emit("CHANNEL_ERROR");
		fireVisible();
		await flush();
		expect(client.created).toHaveLength(2);
	});

	it("uses generations that are unique across helper instances", async () => {
		const { make } = setup();
		const gens: number[] = [];
		make({ bind: (_ch, g) => gens.push(g) });
		make({ bind: (_ch, g) => gens.push(g) });
		await flush();
		expect(gens).toHaveLength(2);
		expect(new Set(gens).size).toBe(2);
	});

	it("never calls onStatus or onChannel after dispose", async () => {
		const { make } = setup();
		const onStatus = vi.fn();
		const onChannel = vi.fn();
		const h = make({ onStatus, onChannel });
		await flush();
		const ch = h.current()!;
		h.dispose();
		ch.emit("SUBSCRIBED");
		await vi.advanceTimersByTimeAsync(60_000);
		expect(onChannel).toHaveBeenCalledTimes(1);
		expect(onStatus).not.toHaveBeenCalled();
	});
});
