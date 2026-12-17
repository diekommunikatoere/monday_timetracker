// lib/supabase/realtime-channel.ts
// Pure factory for a self-healing Supabase Realtime channel. No imports of
// lib/supabase/client.ts and no `document` / `window` access: the wired instance
// (./resilient-channel.ts) injects the real client, the visibility source and the
// auth hooks, so this file is unit-testable with fakes.
//
// Why it exists: realtime-js never resubscribes a channel the server closed (for
// example on token expiry), a channel that joined as anon stays anon after a JWT
// arrives, and `client.channel(topic)` hands back a still-registered channel for a
// reused topic. The helper owns the channel's lifecycle so subscribers only bind
// their handlers.

/** The subscription statuses realtime-js reports to `subscribe()`. */
export type ChannelStatus = "SUBSCRIBED" | "TIMED_OUT" | "CLOSED" | "CHANNEL_ERROR";

/** The part of a RealtimeChannel the helper uses. */
export interface ChannelLike {
	readonly subTopic: string;
	readonly state: string;
	subscribe(callback: (status: ChannelStatus, err?: Error) => void): unknown;
}

/** The part of the Supabase client the helper uses. */
export interface ClientLike<C extends ChannelLike> {
	channel(name: string, params?: Record<string, unknown>): C;
	removeChannel(channel: C): Promise<unknown>;
	getChannels(): C[];
	realtime: {
		isConnected(): boolean;
		accessTokenValue: string | null;
	};
}

/** Minimal timer API, injected so tests can use fake timers. */
export interface Timers {
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(handle: unknown): void;
}

/** Shared dependencies, one set per app (see ./resilient-channel.ts). */
export interface ResilientChannelEnv<C extends ChannelLike> {
	client: ClientLike<C>;
	/** Publishable key: a channel joined with it (or with no token) is "anon". */
	publishableKey: string;
	/** Bring `client.realtime.accessTokenValue` up to date before a join. Must not throw. */
	ensureAuth: () => Promise<void>;
	/** Subscribe to auth changes; the listener gets the token Realtime now holds. Returns an unsubscribe function. */
	onAuthChange: (listener: (token: string | null) => void) => () => void;
	/** Subscribe to the page becoming visible. Returns an unsubscribe function. */
	onVisible: (listener: () => void) => () => void;
	timers: Timers;
	log?: (message: string, detail?: unknown) => void;
}

export interface ResilientChannelOptions<C extends ChannelLike> {
	/** Base topic. With `uniqueTopic` a per-channel suffix is appended. */
	topic: string;
	/**
	 * Append `:${instanceId}:${generation}` to the topic (default `true`). Every
	 * `postgres_changes` subscriber wants this; a presence channel shared by topic
	 * passes `false`.
	 */
	uniqueTopic?: boolean;
	/** Passed to `client.channel()` unchanged on every (re)creation, e.g. presence config. */
	channelParams?: Record<string, unknown>;
	/** Add `.on(...)` bindings. Called before `subscribe()`, once per channel. */
	bind: (channel: C, generation: number) => void;
	/** Called after each channel is created and subscribed. */
	onChannel?: (channel: C, generation: number) => void;
	/** Called for every status of the current channel (never for a replaced one, never after dispose). */
	onStatus?: (status: ChannelStatus, generation: number, err?: Error) => void;
}

export interface ResilientChannel<C extends ChannelLike> {
	/** The current channel, or `null` while (re)creating or after dispose. */
	current(): C | null;
	/** Remove every channel this instance created and stop all timers and listeners. */
	dispose(): void;
	/** Recreate the channel now (merged with any recreate already in flight). */
	recreate(): void;
}

/** Delays between consecutive recreates that never reached SUBSCRIBED. */
export const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000] as const;

// Module-level so generations never collide across helper instances.
let generationCounter = 0;
let instanceCounter = 0;

type Trigger = "init" | "closed" | "error" | "visible" | "auth" | "manual";

/**
 * Create a self-healing channel. The first channel is created right away.
 *
 * Recreates on: `CLOSED` (unless caused by its own removal), `CHANNEL_ERROR` /
 * `TIMED_OUT` while the socket is connected (while disconnected, phoenix rejoins on
 * its own), the page becoming visible while not joined, and an auth change when
 * the channel joined as anon but a JWT is now available. Recreates are
 * single-flight and back off on repeated failure.
 */
export function createResilientChannel<C extends ChannelLike>(env: ResilientChannelEnv<C>, options: ResilientChannelOptions<C>): ResilientChannel<C> {
	const { client, timers, publishableKey } = env;
	const log = env.log ?? (() => {});
	const uniqueTopic = options.uniqueTopic ?? true;
	const instanceId = ++instanceCounter;

	let disposed = false;
	let current: C | null = null;
	/** Generation of `current`; -1 when there is none (also guards our own removal's CLOSED). */
	let currentGeneration = -1;
	/** The access token `current` joined with. */
	let joinToken: string | null = null;
	/** Every channel created and not yet removed, for dispose(). */
	const live = new Set<C>();

	let inflight: Promise<void> | null = null;
	/** An auth change arrived during an in-flight recreate; re-check once it is done. */
	let pendingAuth = false;
	let backoffTimer: unknown = null;
	/** Consecutive recreates that have not reached SUBSCRIBED. */
	let failures = 0;

	const isAnonToken = (token: string | null) => token == null || token === publishableKey;
	const isJoined = (channel: C | null) => channel != null && channel.state === "joined";
	/** True when the current channel joined as anon although Realtime now holds a JWT. */
	const joinedAsAnonWithJwtAvailable = () => current != null && isAnonToken(joinToken) && !isAnonToken(client.realtime.accessTokenValue);

	const cancelBackoff = () => {
		if (backoffTimer != null) {
			timers.clearTimeout(backoffTimer);
			backoffTimer = null;
		}
	};

	const remove = async (channel: C) => {
		live.delete(channel);
		try {
			await client.removeChannel(channel);
		} catch (err) {
			log("removeChannel failed", err);
		}
	};

	const handleStatus = (generation: number, status: ChannelStatus, err?: Error) => {
		if (disposed || generation !== currentGeneration) return;
		options.onStatus?.(status, generation, err);

		if (status === "SUBSCRIBED") {
			failures = 0;
			cancelBackoff();
			return;
		}
		if (status === "CLOSED") {
			trigger("closed");
			return;
		}
		// CHANNEL_ERROR / TIMED_OUT. A heartbeat timeout raises the error before the
		// socket is torn down, so check connectivity one tick later. While
		// disconnected, phoenix rejoins by itself with a refreshed join payload.
		timers.setTimeout(() => {
			if (disposed || generation !== currentGeneration) return;
			if (client.realtime.isConnected()) trigger("error");
		}, 0);
	};

	const create = async () => {
		const old = current;
		current = null;
		currentGeneration = -1;
		joinToken = null;
		if (old) await remove(old);
		if (disposed) return;

		await env.ensureAuth();
		if (disposed) return;

		const generation = ++generationCounter;
		const name = uniqueTopic ? `${options.topic}:${instanceId}:${generation}` : options.topic;

		// A just-removed channel on the same topic may still be registered ("leaving");
		// client.channel(name) would hand it back and subscribe() would be a no-op.
		for (const leftover of client.getChannels().filter((ch) => ch.subTopic === name)) {
			await remove(leftover);
			if (disposed) return;
		}

		const channel = client.channel(name, options.channelParams);
		live.add(channel);
		options.bind(channel, generation);
		current = channel;
		currentGeneration = generation;
		// subscribe() reads the access token synchronously; record what it joins with.
		joinToken = client.realtime.accessTokenValue;
		channel.subscribe((status, err) => handleStatus(generation, status, err));
		options.onChannel?.(channel, generation);
	};

	const run = () => {
		failures++;
		const attempt = (async () => {
			try {
				await create();
			} catch (err) {
				log("channel (re)create failed", err);
				if (!disposed) scheduleBackoff();
			} finally {
				if (inflight === attempt) inflight = null;
			}
			// Other triggers that arrived meanwhile are satisfied by the channel just
			// created. An auth change is not if the join still went out as anon.
			const recheckAuth = pendingAuth;
			pendingAuth = false;
			if (!disposed && recheckAuth && joinedAsAnonWithJwtAvailable()) trigger("auth");
		})();
		inflight = attempt;
	};

	const scheduleBackoff = () => {
		cancelBackoff();
		const delay = BACKOFF_MS[Math.min(Math.max(failures - 1, 0), BACKOFF_MS.length - 1)];
		backoffTimer = timers.setTimeout(() => {
			backoffTimer = null;
			if (!disposed && !inflight) run();
		}, delay);
	};

	function trigger(reason: Trigger) {
		if (disposed) return;
		if (inflight) {
			if (reason === "auth") pendingAuth = true;
			return;
		}
		// The channel from the last recreate failed before SUBSCRIBED: back off
		// instead of looping. Repeated errors just wait for the scheduled attempt.
		if ((reason === "closed" || reason === "error") && failures > 0) {
			if (backoffTimer == null) scheduleBackoff();
			return;
		}
		cancelBackoff();
		run();
	}

	const offAuth = env.onAuthChange((token) => {
		if (disposed || isAnonToken(token)) return;
		if (inflight) {
			pendingAuth = true;
			return;
		}
		if (joinedAsAnonWithJwtAvailable()) trigger("auth");
	});

	const offVisible = env.onVisible(() => {
		if (!isJoined(current)) trigger("visible");
	});

	trigger("init");

	return {
		current: () => current,
		recreate: () => trigger("manual"),
		dispose: () => {
			if (disposed) return;
			disposed = true;
			cancelBackoff();
			offAuth();
			offVisible();
			current = null;
			currentGeneration = -1;
			for (const channel of [...live]) void remove(channel);
		},
	};
}
