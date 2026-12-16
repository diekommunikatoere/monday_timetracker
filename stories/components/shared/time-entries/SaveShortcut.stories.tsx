import { Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { expect, fireEvent, fn, screen, waitFor } from "storybook/test";

import { useSaveShortcut } from "@/components/shared/time-entries/SaveShortcut";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/** A stand-in for a time-entry modal's form: the shortcut target plus the inline error line. */
function SaveShortcutDemo({ onSave, blockedReason, disabled }: { onSave: () => void; blockedReason?: string; disabled?: boolean }) {
	const [error, setError] = useState<string | null>(null);
	const { shortcutProps, confirmDialog } = useSaveShortcut({ onSave, blockedReason, onBlocked: setError, disabled });
	return (
		<>
			<div {...shortcutProps} style={{ maxWidth: "400px" }}>
				{error && <Text c="red">{error}</Text>}
				<TextInput label="Kommentar" defaultValue="Abstimmung mit dem Kunden" />
			</div>
			{confirmDialog}
		</>
	);
}

const meta = {
	component: SaveShortcutDemo,
	args: { onSave: fn() },
} satisfies Meta<typeof SaveShortcutDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

const MOD_ENTER = "{Control>}{Enter}{/Control}";

export const OpensConfirmation: Story = {
	play: async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByLabelText("Kommentar"));
		await userEvent.keyboard(MOD_ENTER);
		const dialog = await screen.findByRole("dialog", { name: "Speichern bestätigen" });
		await waitFor(() => expect(dialog).toBeVisible());
		await expect(screen.getByText("Drücke erneut Strg/⌘ + Enter, um zu speichern.")).toBeVisible();
		await expect(args.onSave).not.toHaveBeenCalled();
	},
};

export const SavesOnSecondPress: Story = {
	play: async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByLabelText("Kommentar"));
		await userEvent.keyboard(MOD_ENTER);
		const confirmButton = await screen.findByRole("button", { name: "Speichern" });
		await waitFor(() => expect(confirmButton).toHaveFocus());
		await userEvent.keyboard(MOD_ENTER);
		await expect(args.onSave).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Speichern bestätigen" })).not.toBeInTheDocument());
	},
};

export const HoldingKeysDoesNotConfirm: Story = {
	play: async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByLabelText("Kommentar"));
		await userEvent.keyboard("{Control>}{Enter}");
		const confirmButton = await screen.findByRole("button", { name: "Speichern" });
		await waitFor(() => expect(confirmButton).toHaveFocus());
		// Still holding the keys: the browser sends auto-repeat keydowns, which are not a second press.
		fireEvent.keyDown(confirmButton, { key: "Enter", code: "Enter", ctrlKey: true, repeat: true });
		fireEvent.keyDown(confirmButton, { key: "Enter", code: "Enter", ctrlKey: true, repeat: true });
		await expect(args.onSave).not.toHaveBeenCalled();
		await waitFor(() => expect(screen.getByRole("dialog", { name: "Speichern bestätigen" })).toBeVisible());
		await userEvent.keyboard("{/Control}");
		await userEvent.keyboard(MOD_ENTER);
		await expect(args.onSave).toHaveBeenCalledTimes(1);
	},
};

export const EscapeCancels: Story = {
	play: async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByLabelText("Kommentar"));
		await userEvent.keyboard(MOD_ENTER);
		const confirmButton = await screen.findByRole("button", { name: "Speichern" });
		await waitFor(() => expect(confirmButton).toHaveFocus());
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Speichern bestätigen" })).not.toBeInTheDocument());
		await expect(args.onSave).not.toHaveBeenCalled();
	},
};

export const Blocked: Story = {
	args: { blockedReason: "Bitte wähle eine Aufgabe und Rolle aus" },
	play: async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByLabelText("Kommentar"));
		await userEvent.keyboard(MOD_ENTER);
		await expect(canvas.getByText("Bitte wähle eine Aufgabe und Rolle aus")).toBeVisible();
		await expect(screen.queryByRole("dialog", { name: "Speichern bestätigen" })).not.toBeInTheDocument();
		await expect(args.onSave).not.toHaveBeenCalled();
	},
};

export const Disabled: Story = {
	args: { disabled: true },
	play: async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByLabelText("Kommentar"));
		await userEvent.keyboard(MOD_ENTER);
		await expect(screen.queryByRole("dialog", { name: "Speichern bestätigen" })).not.toBeInTheDocument();
		await expect(args.onSave).not.toHaveBeenCalled();
	},
};
