// components/dashboard/analytics/AuswertungToolbar.tsx
"use client";

import { ActionIcon, Popover, Switch, Text } from "@mantine/core";
import { WeekPicker } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useState } from "react";

import { Input, Icon } from "@/components";
import { formatLocalDay, getISOWeek, parseLocalDay, startOfISOWeek } from "@/lib/time/calculations";
import { useAuswertungStore } from "@/stores/auswertungStore";

import classes from "@/components/styles/dashboard/analytics/AuswertungToolbar.module.css";

/** `"KW 31 · 27.07. – 02.08.2026"` — the selected ISO week, German-formatted. */
function formatWeekLabel(weekStart: Date): string {
	const { week } = getISOWeek(weekStart);
	const weekEnd = new Date(weekStart);
	weekEnd.setDate(weekEnd.getDate() + 6);

	const startStr = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" }).format(weekStart);
	const endStr = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(weekEnd);

	return `KW ${week} · ${startStr} – ${endStr}`;
}

/**
 * Toolbar for the Auswertung view — search + ISO-week navigation (◀ / ▶
 * stepper, a week picker to jump to any whole week, and a "Diese Woche"
 * reset). Structurally a trimmed-down `AbrechnungToolbar.tsx`:
 * there's only one client-side filter (search), and the week nav replaces
 * Abrechnung's collapsible filter row since it's always relevant, not
 * optional.
 */
export default function AuswertungToolbar() {
	const { filters, setFilter } = useAuswertungStore();
	const weekStart = useAuswertungStore((state) => state.weekStart);
	const stepWeek = useAuswertungStore((state) => state.stepWeek);
	const goToWeekOf = useAuswertungStore((state) => state.goToWeekOf);
	const goToCurrentWeek = useAuswertungStore((state) => state.goToCurrentWeek);

	// Local, un-debounced input state so the text box feels responsive; the store's
	// `filters.search` (and therefore the Fuse search in `useFilteredAuswertung`)
	// only updates ~200ms after typing stops — same pattern as `AbrechnungToolbar`.
	const [searchInput, setSearchInput] = useState(filters.search);
	const [debouncedSearch] = useDebouncedValue(searchInput, 200);
	const [weekPickerOpened, setWeekPickerOpened] = useState(false);

	useEffect(() => {
		setFilter({ search: debouncedSearch });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [debouncedSearch]);

	const isCurrentWeek = !!weekStart && weekStart.getTime() === startOfISOWeek(new Date()).getTime();

	return (
		<div className={classes.container}>
			<div className={classes.toolbar}>
				<div className={classes.searchGroup}>
					<Input placeholder="Mitarbeiter suchen…" value={searchInput} onChange={(event) => setSearchInput(event.currentTarget.value)} leftSection={<Icon name="search" size={16} />} leftSectionPointerEvents="none" clearable onClear={() => setSearchInput("")} clearButtonLabel="Suche löschen" />
				</div>
				<div className={classes.weekNav}>
					<Switch size="sm" label="Inaktive Benutzer einbeziehen" checked={filters.includeInactive} onChange={(event) => setFilter({ includeInactive: event.currentTarget.checked })} />
					<ActionIcon size="lg" variant="secondary" onClick={() => stepWeek(-1)} aria-label="Vorherige Woche">
						<Icon name="chevron_left" />
					</ActionIcon>
					<Text fw={600} size="sm" className={classes.weekLabel}>
						{weekStart ? formatWeekLabel(weekStart) : ""}
					</Text>
					<ActionIcon size="lg" variant="secondary" onClick={() => stepWeek(1)} aria-label="Nächste Woche">
						<Icon name="chevron_right" />
					</ActionIcon>
					<Popover opened={weekPickerOpened} onChange={setWeekPickerOpened} position="bottom" withArrow shadow="md">
						<Popover.Target>
							<ActionIcon size="lg" variant="secondary" onClick={() => setWeekPickerOpened((opened) => !opened)} aria-label="Woche wählen">
								<Icon name="date_range" size={21} />
							</ActionIcon>
						</Popover.Target>
						<Popover.Dropdown>
							<WeekPicker
								value={weekStart ? formatLocalDay(weekStart) : null}
								defaultDate={weekStart ? formatLocalDay(weekStart) : undefined}
								onChange={(value) => {
									if (value) goToWeekOf(parseLocalDay(value));
									setWeekPickerOpened(false);
								}}
								firstDayOfWeek={1}
								highlightToday
							/>
						</Popover.Dropdown>
					</Popover>
					<ActionIcon size="lg" onClick={goToCurrentWeek} disabled={isCurrentWeek} aria-label="Diese Woche">
						<Icon name="today" size={21} />
					</ActionIcon>
				</div>
			</div>
		</div>
	);
}
