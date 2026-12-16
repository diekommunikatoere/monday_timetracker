import { queueItemSync, resolveEffectiveSyncTarget, syncAfterFinalize } from "@/lib/columnSync";

import type { ColumnSyncPort, TimeEntryRow } from "./ports";

async function collectUniqueTargets(entries: TimeEntryRow[]): Promise<Array<{ itemId: string; boardId: string; timeEntryId: string }>> {
	const targets = new Map<string, { itemId: string; boardId: string; timeEntryId: string }>();

	for (const entry of entries) {
		if (!entry.item_id || !entry.board_id) continue;
		const target = await resolveEffectiveSyncTarget(entry.item_id, entry.board_id);
		targets.set(`${target.itemId}:${target.boardId}`, { ...target, timeEntryId: entry.id });
	}

	return [...targets.values()];
}

export const columnSyncPort: ColumnSyncPort = {
	syncNow(entries: TimeEntryRow[], actorId: string): void {
		void (async () => {
			const targets = await collectUniqueTargets(entries);
			for (const target of targets) {
				await syncAfterFinalize(target.itemId, target.boardId, actorId, target.timeEntryId);
			}
		})().catch((err) => {
			console.error("[ColumnSync] Background sync failed:", err);
		});
	},

	queue(entries: TimeEntryRow[], actorId: string): void {
		void (async () => {
			const targets = await collectUniqueTargets(entries);
			for (const target of targets) {
				await queueItemSync(target.itemId, target.boardId, actorId, target.timeEntryId);
			}
		})().catch((err) => {
			console.error("[ColumnSync] Error queueing sync:", err);
		});
	},
};
