// components/sidebar/ItemTimeEntriesView.tsx
"use client";

import { Flex, Text, Card, SimpleGrid, Group, Badge, Divider, ScrollArea, Accordion, Avatar, Switch } from "@mantine/core";
import { useEffect, useState, useMemo } from "react";

import { Icon } from "@/components";
import { useTimeEntryActions } from "@/components/shared/hooks/useTimeEntryActions";
import { formatDuration } from "@/lib/utils";
import { useItemTimeEntriesStore } from "@/stores/itemTimeEntriesStore";
import { useUserStore } from "@/stores/userStore";
import { TimeEntry } from "@/types/time-entry";

import { TimeEntryTable } from "../shared/time-entries/TimeEntryTable";
import { getSidebarColumns } from "../shared/time-entries/TimeEntryTableConfigs";
import { useLiveItemTimeEntries } from "./hooks/useLiveItemTimeEntries";

import styles from "@/components/styles/sidebar/ItemTimeEntriesView.module.css";

/**
 * Props for {@link ItemTimeEntriesView}.
 *
 * @property timeEntries - Pre-fetched {@link TimeEntry} rows for the item, grouped/totalled here by user.
 * @property itemId      - monday item id; sets the context on `useItemTimeEntriesStore` and drives the fetch effect.
 * @property boardId     - monday board id owning the item; part of the store context.
 */
export interface ItemTimeEntriesViewProps {
	timeEntries: TimeEntry[];
	itemId: string;
	boardId: string;
}

/**
 * Renders all time entries logged against a single monday item, inside the
 * item sidebar.
 *
 * On mount/change of `itemId`/`boardId` it calls `setItemContext` +
 * `fetchItemTimeEntries` on `useItemTimeEntriesStore` (which owns `loading`,
 * `error`, `totalDuration`, `durationByRole`, `durationByUser`). The view shows
 * a row of per-**role** duration cards (from `durationByRole`), then groups the
 * passed-in `timeEntries` by `user_id` — each group is an {@link Accordion} item
 * with an avatar, the user name, a total-duration {@link Badge}, and a
 * {@link TimeEntryTable} using {@link getSidebarColumns}.
 *
 * Editing and undoable deletion use the shared entry actions. Durations are in seconds.
 *
 * @param props - Component props.
 * @returns A flex column: role-aggregation cards, a divider, and a scrollable grouped table area.
 */
export function ItemTimeEntriesView({ timeEntries, itemId, boardId }: ItemTimeEntriesViewProps) {
	const { loading, error, totalDuration, durationByRole, durationByUser, setItemContext, fetchItemTimeEntries } = useItemTimeEntriesStore();

	const currentUserId = useUserStore((s) => s.supabaseUser?.id);
	const { edit, duplicate, remove, dialogs } = useTimeEntryActions();

	const [open, setOpen] = useState<string[] | null>(null);
	const [includeInactiveUsers, setIncludeInactiveUsers] = useState(false);

	useEffect(() => {
		setItemContext(itemId, boardId);
		fetchItemTimeEntries();
	}, [itemId, boardId, setItemContext, fetchItemTimeEntries]);

	useLiveItemTimeEntries(itemId);

	const allGroupedEntries = useMemo(() => {
		const groups: Record<string, { userId: string; userName: string; userPhotoUrl: string | null; isActive: boolean; entries: TimeEntry[]; totalDuration: number }> = {};
		timeEntries.forEach((entry) => {
			const userId = entry.user_id;
			const userName = (entry as any).user_name || durationByUser[userId]?.userName || "Unbekannter Benutzer";
			const userPhotoUrl = (entry as any).user_photo_urls?.thumb_small || null;
			const isActive = durationByUser[userId]?.isActive ?? true;

			if (!groups[userId]) {
				groups[userId] = { userId, userName, userPhotoUrl, isActive, entries: [], totalDuration: 0 };
			}
			groups[userId].entries.push(entry);
			groups[userId].totalDuration += entry.duration;
		});
		return Object.values(groups).sort((a, b) => b.totalDuration - a.totalDuration);
	}, [timeEntries, durationByUser]);

	const groupedEntries = useMemo(() => (includeInactiveUsers ? allGroupedEntries : allGroupedEntries.filter((g) => g.isActive)), [allGroupedEntries, includeInactiveUsers]);

	const columns = getSidebarColumns({
		onEdit: edit,
		onDelete: remove,
		onDuplicate: duplicate,
		currentUserId,
	});

	return (
		<Flex direction="column" style={{ height: "100%" }}>
			{/* Aggregations by Role */}
			<SimpleGrid p="sm" type="container" cols={{ base: 1, "500px": 2, "620px": 3, "800px": 4 }} spacing="sm">
				{Object.values(durationByRole).map((role) => (
					<Card key={role.roleId} withBorder padding="md" radius="md" style={{ flex: 1, minWidth: "150px", flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--theme--card)", borderColor: "var(--theme--border)" }}>
						<Text size="xs" c={"var(--theme--muted-foreground)"} tt="uppercase" fw={700} lh={1}>
							{role.roleName}
						</Text>
						<Text c={"var(--theme--card-foreground)"} fw={700} size="sm" lh={1}>
							{formatDuration(role.duration)}
						</Text>
					</Card>
				))}
			</SimpleGrid>

			<Divider color="var(--theme--border)" m={"sm"} />

			{allGroupedEntries.length > 0 && (
				<Flex justify="flex-end" px="sm" pb="xs">
					<Switch size="xs" label="Inaktive Benutzer einbeziehen" checked={includeInactiveUsers} onChange={(e) => setIncludeInactiveUsers(e.currentTarget.checked)} />
				</Flex>
			)}

			{/* Grouped Tables */}
			<ScrollArea style={{ flex: 1 }}>
				{loading && timeEntries.length === 0 ? (
					<Flex justify="center" p="xl">
						<Text>Lade Zeiteinträge...</Text>
					</Flex>
				) : error ? (
					<Flex justify="center" p="xl">
						<Text c="red">{error}</Text>
					</Flex>
				) : groupedEntries.length === 0 ? (
					<Flex justify="center" p="xl">
						<Text>Keine Zeiteinträge gefunden.</Text>
					</Flex>
				) : (
					<Accordion multiple value={open || []} onChange={(values) => setOpen(values.length > 0 ? values : null)} disableChevronRotation classNames={styles} p="sm">
						{groupedEntries.map((group) => (
							<Accordion.Item key={group.userId} value={group.userId}>
								<Accordion.Control chevron={open && open.includes(group.userId) ? <Icon name={"collapse_all"} size={21} /> : <Icon name={"expand_all"} size={21} />}>
									<Group justify="space-between" pr="md">
										<Flex direction="row" align="center" gap="sm">
											<Avatar src={group.userPhotoUrl} alt={group.userName} radius="xl" size="sm">
												{group.userName.charAt(0)}
											</Avatar>
											<Text fw={600}>{group.userName}</Text>
											{!group.isActive && (
												<Badge size="xs" color="gray" variant="light">
													Inaktiv
												</Badge>
											)}
										</Flex>
										<Badge variant="light" size="md" style={{ pointerEvents: "none" }} classNames={{ label: styles.badgeLabel }}>
											{formatDuration(group.totalDuration)}
										</Badge>
									</Group>
								</Accordion.Control>
								<Accordion.Panel>
									<Flex style={{ flex: 1, width: "100%" }}>
										<TimeEntryTable timeEntries={group.entries} columns={columns} scrollable />
									</Flex>
								</Accordion.Panel>
							</Accordion.Item>
						))}
					</Accordion>
				)}
			</ScrollArea>

			{dialogs}
		</Flex>
	);
}
