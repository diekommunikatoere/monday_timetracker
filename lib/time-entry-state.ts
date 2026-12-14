export function isDraft(entry: { timer_state?: unknown }): boolean {
	return entry.timer_state === "parked";
}

export function isFinalized(entry: { timer_state?: unknown }): boolean {
	return entry.timer_state === "finalized";
}
