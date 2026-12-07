import { Flex } from "@mantine/core";

import { Button } from "@/components";

/**
 * Full-viewport error screen with a "Seite neu laden" button that reloads the page.
 *
 * @param props         - Component props.
 * @param props.message - Error text to show; falls back to a generic German message when empty.
 * @returns A centered error message with a reload button.
 */
export default function ErrorState({ message }: { message: string }) {
	return (
		<Flex direction="column" align="center" justify="center" gap="lg" p="md" style={{ minHeight: "100vh", textAlign: "center" }}>
			<Flex direction="column" align="center" justify="center" gap={0}>
				<h2 className="text-lg font-semibold" style={{ color: "var(--theme--destructive)", marginBottom: "0" }}>
					Och nö...
				</h2>
				<p style={{ color: "var(--theme--foreground)", textAlign: "center", maxWidth: "min(600px, 90%)" }}>{message || "Es ist ein Fehler aufgetreten. Bitte versuch die Seite neu zu laden oder kontaktiere den Support, wenn das Problem weiterhin besteht."}</p>
			</Flex>
			<Button variant="primary" onClick={() => window.location.reload()}>
				Seite neu laden
			</Button>
		</Flex>
	);
}
