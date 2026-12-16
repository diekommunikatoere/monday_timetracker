// app/api/admin/sentinel/route.ts
import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { HttpError } from "@/lib/http-error";
import { getSentinelSettings, getSentinelState, getSentinelStatus, parseSentinelSettingsPatch, SENTINEL_SETTINGS_KEY, sentinel, valve } from "@/lib/sentinel";
import { setSetting } from "@/lib/settings";

/**
 * GET /api/admin/sentinel
 * Settings, live Pipe counts and the last cycle's status.
 */
export const GET = withCaller(
	async () => {
		const [{ settings, persisted }, live] = await Promise.all([getSentinelSettings(), getSentinelStatus()]);

		return NextResponse.json({
			success: true,
			settings,
			settingsPersisted: persisted,
			...live,
			running: valve.isRunning(),
			disabled: sentinel.isDisabled(),
		});
	},
	{ admin: true },
);

/**
 * PATCH /api/admin/sentinel
 * Updates `intervalSeconds` and/or `valveOpen`. The new values are pushed straight into the
 * Valve (instead of waiting out the settings cache); a changed interval re-arms a pending timer,
 * and opening the Valve arms it so collected work drains.
 */
export const PATCH = withCaller(
	async (request, caller) => {
		const parsed = parseSentinelSettingsPatch(await request.json().catch(() => null));
		if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

		const { settings: current } = await getSentinelSettings();
		const merged = { ...current, ...parsed.patch };

		const actor = await caller.profile().catch(() => null);
		await setSetting(SENTINEL_SETTINGS_KEY, merged, actor?.id ?? null);

		getSentinelState().settings = merged;
		if (merged.intervalSeconds !== current.intervalSeconds) valve.rearm();
		if (merged.valveOpen && !current.valveOpen) valve.arm();

		return NextResponse.json({ success: true, settings: merged });
	},
	{ admin: true },
);

/**
 * POST /api/admin/sentinel
 * "Jetzt ausführen": runs a cycle now, even if the Valve is closed. Answers 202 once the cycle
 * is under way (the UI polls GET), or 409 when it can't start.
 */
export const POST = withCaller(
	async () => {
		if (valve.isRunning()) throw new HttpError(409, "Durchlauf läuft bereits");

		const run = valve.cycle({ force: true });
		const early = await Promise.race([run, new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000))]);

		if (early && !early.ran && "reason" in early) {
			const error = early.reason === "locked" ? "Ein anderer Prozess führt gerade einen Durchlauf aus" : "Durchlauf läuft bereits";
			throw new HttpError(409, error, { reason: early.reason });
		}
		return NextResponse.json({ success: true }, { status: 202 });
	},
	{ admin: true },
);
