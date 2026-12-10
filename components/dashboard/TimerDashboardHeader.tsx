"use client";

import { ActionIcon, Center, Flex, SegmentedControl, Tooltip, Text } from "@mantine/core";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Icon, Logo } from "@/components";
import DashboardMenuButton from "@/components/dashboard/DashboardMenuButton";
import EmptyCommentConfirmationModal from "@/components/dashboard/EmptyCommentConfirmationModal";
import SaveTimerModal from "@/components/dashboard/SaveTimerModal";
import ManualTimeEntryButton from "@/components/timer/ManualTimeEntryButton";
import { ManualTimeEntryModal } from "@/components/timer/ManualTimeEntryModal";
import TimerContainer from "@/components/timer/TimerContainer";
import { useTimerContext } from "@/contexts/TimerContext";
import { APP_VERSION } from "@/lib/version";
import { useModalStore } from "@/stores/modalStore";
import { useMondayStore } from "@/stores/mondayStore";
import { useTimeEntriesStore } from "@/stores/timeEntriesStore";
import { useUserStore } from "@/stores/userStore";

import styles from "@/components/styles/dashboard/TimerDashboardHeader.module.css";

/**
 * `TimerDashboardHeader` — top app header for the timer dashboard widget.
 *
 * Composes the brand logo, the "manual time entry" trigger, the theme toggle,
 * and the live {@link TimerContainer}. It also mounts the modal layer for this
 * dashboard: {@link ManualTimeEntryModal}, `SaveTimerModal`, and
 * `EmptyCommentConfirmationModal` — the latter two being driven by
 * `useModalStore` so the save flow can be opened from `actions.openSaveModal`
 * inside {@link useTimer}.
 *
 * Reads `appTheme` from `useUserStore` to pick a `brand` (light) vs `light`
 * (dark) logo variant, and reads timer `actions`/`state` from
 * {@link useTimerContext} to wire the empty-comment confirmation modal's
 * `onConfirm`/`isSaving` props.
 *
 * @returns A header containing the logo, manual-entry button, theme toggle, and
 *          timer, followed by the manual-entry, save, and empty-comment modals.
 */
export function TimerDashboardHeader() {
	const { allEntries, refreshing, refetch } = useTimeEntriesStore();
	const userId = useUserStore((state) => state.supabaseUser?.id);
	const pathname = usePathname();
	const dashboardViewMode = useUserStore((state) => state.dashboardViewMode);
	const setDashboardViewMode = useUserStore((state) => state.setDashboardViewMode);
	const [showManualSaveModal, setShowManualSaveModal] = useState(false);
	const { showTimerSave, closeTimerSave, showEmptyCommentConfirmation, closeEmptyCommentConfirmation } = useModalStore((s) => s);
	const { actions, state } = useTimerContext();
	const appTheme = useUserStore((state) => state.appTheme);
	const [totalHoursToday, setTotalHoursToday] = useState(0);

	const logoStyle = appTheme === "light" ? "brand" : "light";

	useEffect(() => {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const totalSecondsToday = allEntries.filter((entry) => entry.user_id === userId && new Date(entry.start_time) >= today).reduce((sum, entry) => sum + (entry.duration ?? 0), 0);
		setTotalHoursToday(totalSecondsToday / 3600); // Convert seconds to hours
	}, [allEntries, userId]);

	const handleManualTimeModalOpen = useCallback(() => {
		setShowManualSaveModal(true);
	}, []);

	const handleManualTimeModalClose = useCallback(() => {
		setShowManualSaveModal(false);
	}, []);

	const timeEntriesPath = "/dashboards";

	return (
		<>
			<header className={styles.header}>
				<Flex gap="sm" className={styles.leftSection}>
					<Flex gap="sm" className={styles.leftInner}>
						<DashboardMenuButton />

						<Tooltip label={`v${APP_VERSION}`} position="bottom">
							<Logo size={{ height: 21 }} style={logoStyle} loading="eager" />
						</Tooltip>
					</Flex>
					<Flex align="center" gap="sm" className={styles.rightInner}>
						<Flex className={styles.totalToday} align="center" gap={8} style={{ backgroundColor: "var(--theme--card)", padding: ".5rem 1rem", borderRadius: 4 }} wrap="wrap">
							{/* Total hours today */}
							<Text className={styles.textToday} size="sm" fw={600} ta="center">
								Heute:
							</Text>
							<Text size="sm" fw={600} ff="mono" ta="center">
								{totalHoursToday.toFixed(2)} h
							</Text>
						</Flex>
						<ManualTimeEntryButton
							onClick={() => {
								handleManualTimeModalOpen();
							}}
						/>
					</Flex>
				</Flex>
				<div className={styles.rightSection}>
					<TimerContainer />
				</div>

				<Flex align="center" gap="xs">
					{pathname === timeEntriesPath && (
						<>
							<Tooltip label="Aktualisieren" position="top" withArrow>
								<ActionIcon
									variant="secondary"
									aria-label="Aktualisieren"
									loading={refreshing}
									disabled={!userId}
									onClick={() => {
										if (userId) refetch(userId);
									}}
								>
									<Icon name="refresh" size={21} />
								</ActionIcon>
							</Tooltip>
							<SegmentedControl
								data={[
									{
										value: "table",
										label: (
											<Center style={{ gap: 4 }}>
												<Icon name="table" size={16} />
												<span>Tabelle</span>
											</Center>
										),
									},
									{
										value: "calendar",
										label: (
											<Center style={{ gap: 4 }}>
												<Icon name="event_note" size={16} />
												<span>Kalender</span>
											</Center>
										),
									},
								]}
								value={dashboardViewMode === "table" ? "table" : "calendar"}
								onChange={(value) => setDashboardViewMode(value === "table" ? "table" : "calendar")}
								radius="md"
								disabled={pathname !== timeEntriesPath}
							/>
						</>
					)}
				</Flex>
			</header>
			<ManualTimeEntryModal show={showManualSaveModal} onClose={handleManualTimeModalClose} />
			<SaveTimerModal show={showTimerSave} onClose={closeTimerSave} />
			<EmptyCommentConfirmationModal show={showEmptyCommentConfirmation} onClose={closeEmptyCommentConfirmation} onConfirm={actions.confirmSaveAsDraft} isSaving={state.isSaving} />
		</>
	);
}

export default TimerDashboardHeader;
