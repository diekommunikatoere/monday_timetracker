import { Flex, Loader, LoadingOverlay } from "@mantine/core";

/**
 * Blurred full-overlay loading indicator (always visible while mounted, `zIndex` 1000).
 *
 * @param props      - Component props.
 * @param props.text - Caption under the loader; defaults to `"Wird geladen..."`.
 * @returns A Mantine `LoadingOverlay` with a loader and caption.
 */
export default function LoadingState({ text }: { text?: string }) {
	const renderChildren = () => {
		return (
			<Flex direction="column" align="center" justify="center" gap="md">
				<Loader color="var(--theme--primary)" />
				{text || "Wird geladen..."}
			</Flex>
		);
	};

	return <LoadingOverlay visible={true} zIndex={1000} overlayProps={{ blur: 10 }} loaderProps={{ children: renderChildren() }} />;
}
