// components/dashboard/TimeEntriesTable.tsx
"use client";

import { Flex, Select, Input, Pagination } from "@mantine/core";
import { useEffect, useState } from "react";

import { useTimeEntryActions } from "@/components/shared/hooks/useTimeEntryActions";
import { useHydration } from "@/lib/store-utils";
import { useTimeEntriesStore, TIME_ENTRIES_PAGE_SIZES, DEFAULT_TIME_ENTRIES_PAGE_SIZE } from "@/stores/timeEntriesStore";
import { useUserStore } from "@/stores/userStore";

import { TimeEntryTable } from "../shared/time-entries/TimeEntryTable";
import { getDashboardColumns } from "../shared/time-entries/TimeEntryTableConfigs";
import BulkActionButtons from "./BulkActionButtons";
import { useFilteredTimeEntries } from "./hooks/useFilteredTimeEntries";
import TimeEntriesToolbar from "./TimeEntriesToolbar";

/** Dashboard entries with client-side filtering, pagination, and shared entry actions. */
export default function TimeEntriesTable() {
	const { loading, error, page, pageSize, setPage, setPageSize, filters } = useTimeEntriesStore();
	const { pageEntries, pageCount, filterOptions } = useFilteredTimeEntries();
	const isHydrated = useHydration();
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const { edit, assign, duplicate, remove, removeMany, dialogs } = useTimeEntryActions();
	const userId = useUserStore((state) => state.supabaseUser?.id);

	// Rows shown on a page/page-size/filter change are no longer the ones
	// selection was computed against — clear it rather than acting on stale row ids.
	useEffect(() => {
		setSelectedIds([]);
	}, [page, pageSize, filters]);

	// A filter/pageSize change (or a delete emptying the current page) can leave
	// `page` past the end of the filtered result set — clamp it back.
	useEffect(() => {
		if (page > pageCount) setPage(pageCount);
	}, [page, pageCount, setPage]);

	const handleSelectAll = (checked: boolean) => {
		if (checked) {
			const ownEntryIds = pageEntries.filter((entry) => entry.user_id === userId).map((entry) => entry.id);
			setSelectedIds(ownEntryIds);
		} else {
			setSelectedIds([]);
		}
	};

	const handleRowSelect = (entryId: string, checked: boolean) => {
		if (checked) {
			setSelectedIds((prev) => [...prev, entryId]);
		} else {
			setSelectedIds((prev) => prev.filter((id) => id !== entryId));
		}
	};

	const columns = getDashboardColumns({
		onEdit: edit,
		onDelete: remove,
		onSaveDraft: assign,
		onDuplicate: duplicate,
		onSelectRow: handleRowSelect,
		onSelectAll: handleSelectAll,
		selectedIds,
		currentUserId: userId,
	});

	// Show the default page size until the persisted store has rehydrated on the
	// client — reading `pageSize` before that would render a value the server
	// didn't render, causing a hydration mismatch.
	const displayedPageSize = isHydrated ? pageSize : DEFAULT_TIME_ENTRIES_PAGE_SIZE;

	return (
		<>
			<Flex direction="column" style={{ flex: 1, minHeight: 0, width: "100%" }}>
				<TimeEntriesToolbar filterOptions={filterOptions} />

				<TimeEntryTable timeEntries={pageEntries} columns={columns} loading={loading} error={error} selectedIds={selectedIds} scrollable />

				<Flex justify="space-between" align="center" px="md" py="sm" style={{ flexShrink: 0 }}>
					{pageCount > 1 ? <Pagination total={pageCount} value={page} onChange={setPage} boundaries={1} /> : <div />}
					<Flex align="center" gap={8}>
						<Input.Label mb={0} size="xs">
							Pro Seite
						</Input.Label>
						<Select data={TIME_ENTRIES_PAGE_SIZES.map(String)} value={String(displayedPageSize)} onChange={(value) => value && setPageSize(Number(value))} disabled={!isHydrated} allowDeselect={false} w={80} size="sm" style={{ flexShrink: 0 }} checkIconPosition="right" />
					</Flex>
				</Flex>
			</Flex>

			{dialogs}
			<BulkActionButtons selectedIds={selectedIds} onBulkDelete={() => removeMany(selectedIds, () => setSelectedIds([]))} onClearSelection={() => setSelectedIds([])} />
		</>
	);
}
