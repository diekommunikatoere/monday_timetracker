import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ResilientChannelOptions } from "@/lib/supabase/realtime-channel";

type Opts = ResilientChannelOptions<any>;

const harness = vi.hoisted(() => ({
	opts: null as Opts | null,
	current: null as any,
	dispose: vi.fn(),
}));

vi.mock("@/lib/supabase/resilient-channel", () => ({
	subscribeResilient: (opts: Opts) => {
		harness.opts = opts;
		return { current: () => harness.current, dispose: harness.dispose, recreate: vi.fn() };
	},
}));

import { useEditPresenceStore } from "./editPresenceStore";

function fakeChannel(state: Record<string, unknown[]> = {}) {
	const handlers: (() => void)[] = [];
	return {
		handlers,
		track: vi.fn(async () => "ok"),
		presenceState: vi.fn(() => state),
		on: vi.fn((_type: string, _filter: unknown, cb: () => void) => {
			handlers.push(cb);
		}),
	};
}

/** Simulate the helper creating a channel of the given generation. */
function createChannel(channel: ReturnType<typeof fakeChannel>, generation: number) {
	harness.opts!.bind(channel, generation);
	harness.current = channel;
	harness.opts!.onChannel?.(channel, generation);
}

beforeEach(() => {
	useEditPresenceStore.getState().disconnect();
	harness.opts = null;
	harness.current = null;
	harness.dispose.mockClear();
});

describe("editPresenceStore with a resilient channel", () => {
	it("connects with a fixed topic and the presence key params", () => {
		useEditPresenceStore.getState().connect("acc", "p1", "Ada");
		expect(harness.opts).toMatchObject({ topic: "entry-edits:acc", uniqueTopic: false });
		expect((harness.opts!.channelParams as any).config.presence.key).toEqual(expect.any(String));
	});

	it("after CLOSED and a recreate, track() and presenceState() use the new channel and a late SUBSCRIBED of the old one is ignored", () => {
		const store = useEditPresenceStore;
		store.getState().connect("acc", "p1", "Ada");
		// Node's global navigator has no onLine; the browser default is online.
		store.setState({ browserOnline: true });

		const old = fakeChannel();
		createChannel(old, 1);
		harness.opts!.onStatus!("SUBSCRIBED", 1);
		expect(store.getState().channelStatus).toBe("SUBSCRIBED");
		expect(old.track).toHaveBeenCalledTimes(1);

		harness.opts!.onStatus!("CLOSED", 1);
		expect(store.getState().channelStatus).toBe("DISCONNECTED");

		const fresh = fakeChannel({ other: [{ entryId: "e1", profileId: "p2", name: "Bob", claimedAt: 1, lastActiveAt: Date.now() }] });
		createChannel(fresh, 2);

		// late status from the replaced channel: ignored
		harness.opts!.onStatus!("SUBSCRIBED", 1);
		expect(store.getState().channelStatus).toBe("DISCONNECTED");
		expect(old.track).toHaveBeenCalledTimes(1);

		harness.opts!.onStatus!("SUBSCRIBED", 2);
		expect(store.getState().channelStatus).toBe("SUBSCRIBED");
		expect(fresh.track).toHaveBeenCalledTimes(1);

		store.getState().beginEdit("e9");
		expect(fresh.track).toHaveBeenCalledTimes(2);
		expect(old.track).toHaveBeenCalledTimes(1);

		// presence sync of the old channel is ignored, the new one is read
		old.handlers[0]();
		expect(fresh.presenceState).not.toHaveBeenCalled();
		fresh.handlers[0]();
		expect(fresh.presenceState).toHaveBeenCalled();
		expect(store.getState().locksByEntryId.e1?.state).toBe("busy");
	});

	it("disconnect disposes the helper", () => {
		useEditPresenceStore.getState().connect("acc", "p1", "Ada");
		useEditPresenceStore.getState().disconnect();
		expect(harness.dispose).toHaveBeenCalledTimes(1);
		expect(useEditPresenceStore.getState().channelStatus).toBe("IDLE");
	});
});
