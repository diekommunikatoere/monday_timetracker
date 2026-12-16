// components/dashboard/analytics/AbrechnungToolbar.tsx
"use client";

import { ActionIcon, Button, Tooltip, Collapse, MultiSelect, NumberInput, Select, Loader } from "@mantine/core";
import { type DatesRangeValue, DatePickerInput } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useState } from "react";

import { Input, Icon } from "@/components";
import { formatLocalDay, parseLocalDay } from "@/lib/time/calculations";
import { useAbrechnungStore } from "@/stores/abrechnungStore";

import { hasActiveAbrechnungFilters, type AbrechnungBoardOption, type AbrechnungOption } from "./abrechnungRows";

import classes from "@/components/styles/dashboard/analytics/AbrechnungToolbar.module.css";

/**
 * Props for {@link AbrechnungToolbar}.
 *
 * @property boardOptions - Budget boards present in `activeBoards` (from
 *   `useFilteredAbrechnung`), so the Budget-Board dropdown lists no dead values. Passed in
 *   rather than recomputed here so the filter pass only runs once per render, in the parent —
 *   same reasoning as `TimeEntriesToolbar`'s `filterOptions` prop.
 * @property statusOptions - Budget-item statuses present in `activeBoards` (from
 *   `useFilteredAbrechnung`), so the "Budget-Status" multi-select lists no dead values. Passed in
 *   rather than recomputed here so the filter pass only runs once per render, in the parent —
 *   same reasoning as `TimeEntriesToolbar`'s `filterOptions` prop.
 * @property linkedStatusOptions - Linked-item (job-board) statuses present in `activeBoards`,
 *   for the separate "Projekt-Status" multi-select — a different vocabulary from `statusOptions`.
 */
interface AbrechnungToolbarProps {
	boardOptions: AbrechnungBoardOption[];
	statusOptions: AbrechnungOption[];
	linkedStatusOptions: AbrechnungOption[];
}

/**
 * Toolbar for the Abrechnung active view — search + Budget-Board + Budget-Status +
 * Projekt-Status (both multi-select, any-of) + Zeitraum + Auslastung filters. Structurally a
 * copy of `components/dashboard/TimeEntriesToolbar.tsx`, adapted to
 * `useAbrechnungStore`'s `filters`: see that store's `AbrechnungFilters` doc for which
 * fields refetch (the date range, server-side) vs. filter client-side (search, board,
 * utilization).
 *
 * Only affects the active (current-year) table — the Archiv section below it is
 * intentionally never filtered, so this toolbar renders above the active section only.
 */
export default function AbrechnungToolbar({ boardOptions, statusOptions, linkedStatusOptions }: AbrechnungToolbarProps) {
	const { filters, setFilter, resetFilters, fetchActiveBudgetData } = useAbrechnungStore();
	const [showFilters, setShowFilters] = useState(false);
	const [isRefreshing, setIsRefreshing] = useState(false);

	// Local, un-debounced input state so the text box feels responsive; the store's
	// `filters.search` (and therefore the Fuse search in `useFilteredAbrechnung`) only
	// updates ~200ms after typing stops.
	const [searchInput, setSearchInput] = useState(filters.search);
	const [debouncedSearch] = useDebouncedValue(searchInput, 200);

	useEffect(() => {
		setFilter({ search: debouncedSearch });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [debouncedSearch]);

	// The date range triggers a server refetch (see the store), so it gets its own,
	// longer debounce to avoid firing a request per calendar click while picking a range.
	const [dateRangeInput, setDateRangeInput] = useState<DatesRangeValue<string>>([filters.startDate && formatLocalDay(filters.startDate), filters.endDate && formatLocalDay(filters.endDate)]);
	const [debouncedDateRange] = useDebouncedValue(dateRangeInput, 400);

	useEffect(() => {
		const [start, end] = debouncedDateRange;
		setFilter({ startDate: start ? parseLocalDay(start) : null, endDate: end ? parseLocalDay(end) : null });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [debouncedDateRange]);

	const hasActiveFilters = hasActiveAbrechnungFilters(filters);

	const handleReset = () => {
		setSearchInput("");
		setDateRangeInput([null, null]);
		resetFilters();
	};

	const handleToggleFilters = () => {
		setShowFilters((prev) => !prev);
	};

	// Bypasses getBudgetBoardItems's monday-layer cache (?refresh=1) for when a budget/status
	// value was just edited directly in monday and the cache's 10-minute TTL hasn't lapsed yet.
	const handleRefresh = async () => {
		if (isRefreshing) return;
		setIsRefreshing(true);
		try {
			await fetchActiveBudgetData(true);
		} finally {
			setIsRefreshing(false);
		}
	};

	return (
		<div className={classes.container}>
			<div className={classes.toolbar}>
				<div className={classes.searchGroup}>
					<Input
						placeholder="Budget-Item oder Projekt suchen…"
						value={searchInput}
						onChange={(event) => setSearchInput(event.currentTarget.value)}
						leftSection={<Icon name="search" size={16} color="var(--theme--muted-foreground)" />}
						leftSectionPointerEvents="none"
						clearable
						onClear={() => setSearchInput("")}
						clearButtonLabel="Suche löschen"
					/>
					<div className={classes.buttonGroup}>
						<Tooltip label={showFilters ? "Filter ausblenden" : "Filter einblenden"} position="top" withArrow>
							<ActionIcon size="lg" variant={showFilters ? undefined : "secondary"} onClick={handleToggleFilters} aria-label={showFilters ? "Filter ausblenden" : "Filter einblenden"}>
								<Icon name={showFilters ? "filter_alt_off" : "filter_alt"} />
							</ActionIcon>
						</Tooltip>
						<Tooltip label="Daten aktualisieren" position="top" withArrow>
							<ActionIcon size="lg" variant="secondary" onClick={handleRefresh} disabled={isRefreshing} aria-label="Daten aktualisieren">
								{isRefreshing ? <Loader size={16} /> : <Icon name="refresh" />}
							</ActionIcon>
						</Tooltip>
						{hasActiveFilters && (
							<Button variant="outline" onClick={handleReset} className={classes.resetButton}>
								Filter zurücksetzen
							</Button>
						)}
					</div>
				</div>
				<Collapse expanded={showFilters} className={classes.filtersCollapse} transitionDuration={200} keepMounted>
					<div className={classes.filtersRow}>
						<Select placeholder="Budget-Board" data={boardOptions.map((b) => ({ value: b.id, label: b.name }))} value={filters.boardId} onChange={(value) => setFilter({ boardId: value })} clearable />
						<MultiSelect
							aria-label="Budget-Status"
							placeholder={filters.status.length === 0 ? "Budget-Status" : undefined}
							data={statusOptions.map((s) => ({ value: s.id, label: s.name }))}
							value={filters.status}
							onChange={(value) => setFilter({ status: value })}
							searchable
							clearable
							clearButtonProps={{ "aria-label": "Budget-Status zurücksetzen" }}
						/>
						<MultiSelect
							aria-label="Projekt-Status"
							placeholder={filters.linkedStatus.length === 0 ? "Projekt-Status" : undefined}
							data={linkedStatusOptions.map((s) => ({ value: s.id, label: s.name }))}
							value={filters.linkedStatus}
							onChange={(value) => setFilter({ linkedStatus: value })}
							searchable
							clearable
							clearButtonProps={{ "aria-label": "Projekt-Status zurücksetzen" }}
						/>
						<DatePickerInput type="range" allowSingleDateInRange placeholder="Zeitraum wählen" value={dateRangeInput} onChange={setDateRangeInput} valueFormat="DD.MM.YYYY" clearable leftSection={<Icon name="date_range" size={18} />} leftSectionPointerEvents="none" highlightToday withWeekNumbers />
						<NumberInput placeholder="Auslastung in % von" suffix=" %" min={0} allowNegative={false} clampBehavior="none" value={filters.utilizationMin ?? ""} onChange={(value) => setFilter({ utilizationMin: value === "" ? null : Number(value) })} />
						<NumberInput placeholder="Auslastung in % bis" suffix=" %" min={0} allowNegative={false} clampBehavior="none" value={filters.utilizationMax ?? ""} onChange={(value) => setFilter({ utilizationMax: value === "" ? null : Number(value) })} />
					</div>
				</Collapse>
			</div>
		</div>
	);
}
