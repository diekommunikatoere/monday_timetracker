import { Button, Group, Modal, Select, Stack, Text, TextInput, type ModalProps } from "@mantine/core";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

/*
 * Mantine's Modal, styled by the `Modal` entry in components/ui/theme/theme.ts
 * (popover surface, header divider, semibold title). Compose the content directly:
 * `title` renders the header, children render the body, and actions go in a
 * `<Group justify="flex-end">` at the end of the body.
 *
 * The open modal renders in a portal outside the story canvas, so the play
 * functions query `screen` instead of `canvas`.
 */

function InteractiveModalDemo({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
	const [open, setOpen] = useState(initiallyOpen);

	return (
		<div style={{ minHeight: initiallyOpen ? "360px" : undefined }}>
			<Button onClick={() => setOpen(true)}>Zeiteintrag bearbeiten</Button>

			<Modal opened={open} onClose={() => setOpen(false)} size="md" title="Zeiteintrag bearbeiten">
				<Stack gap="md">
					<Select
						label="Rolle"
						defaultValue="dev"
						data={[
							{ value: "dev", label: "Entwicklung" },
							{ value: "design", label: "Screendesign" },
							{ value: "pm", label: "Projektmanagement" },
						]}
					/>
					<TextInput label="Kommentar" defaultValue="UI-Komponenten in Storybook dokumentiert" />
					<Group justify="flex-end">
						<Button variant="outline" onClick={() => setOpen(false)}>
							Abbrechen
						</Button>
						<Button onClick={() => setOpen(false)}>Speichern</Button>
					</Group>
				</Stack>
			</Modal>
		</div>
	);
}

function ConfirmationModalDemo({ onConfirm }: { onConfirm: () => void }) {
	const [open, setOpen] = useState(false);

	return (
		<div>
			<Button variant="destructive" onClick={() => setOpen(true)}>
				Löschen bestätigen
			</Button>
			<Modal opened={open} onClose={() => setOpen(false)} size="sm" title="Eintrag löschen">
				<Text size="sm" mb="lg">
					Möchtest du diesen Zeiteintrag wirklich löschen? Du kannst die Aktion 10 Sekunden lang rückgängig machen.
				</Text>
				<Group justify="flex-end">
					<Button variant="outline" onClick={() => setOpen(false)}>
						Abbrechen
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							onConfirm();
							setOpen(false);
						}}
					>
						Löschen
					</Button>
				</Group>
			</Modal>
		</div>
	);
}

function ModalPreview(props: Pick<ModalProps, "opened" | "onClose" | "size" | "centered" | "fullScreen" | "radius" | "padding" | "xOffset" | "yOffset" | "withCloseButton">) {
	return (
		<div style={{ height: "300px", overflow: "hidden", transform: "translateZ(0)", borderRadius: "8px", border: "1px dashed var(--theme--border)" }}>
			<Modal {...props} title="Zeiteintrag bearbeiten" withinPortal={false} trapFocus={false} lockScroll={false} returnFocus={false} closeOnEscape={false} closeOnClickOutside={false}>
				<Text size="sm" mb="lg">
					Inhalt des Dialogs
				</Text>
				<Group justify="flex-end">
					<Button variant="outline">Abbrechen</Button>
					<Button>Speichern</Button>
				</Group>
			</Modal>
		</div>
	);
}

const meta = {
	component: Modal,
	tags: ["autodocs"],
	args: { opened: true, onClose: fn() },
	argTypes: {
		opened: { control: "boolean", description: "Whether the modal is visible." },
		size: { control: "select", options: ["xs", "sm", "md", "lg", "xl"], description: "Modal width preset; CSS lengths are also supported.", table: { defaultValue: { summary: "md" } } },
		centered: { control: "boolean", description: "Centers the modal vertically.", table: { defaultValue: { summary: "false" } } },
		fullScreen: { control: "boolean", description: "Fills the available area, overriding the size preset.", table: { defaultValue: { summary: "false" } } },
		radius: { control: "select", options: ["xs", "sm", "md", "lg", "xl"], description: "Corner radius preset.", table: { defaultValue: { summary: "theme.defaultRadius" } } },
		padding: { control: "select", options: ["xs", "sm", "md", "lg", "xl"], description: "Padding of the header and body.", table: { defaultValue: { summary: "md" } } },
		xOffset: { control: "text", description: "Horizontal offset from the edges.", table: { defaultValue: { summary: "5vw" } } },
		yOffset: { control: "text", description: "Vertical offset when not centered.", table: { defaultValue: { summary: "5dvh" } } },
		withCloseButton: { control: "boolean", description: "Shows the close button in the header.", table: { defaultValue: { summary: "true" } } },
		title: { control: false, description: "Header title. Omit it together with `withCloseButton={false}` to render no header." },
		children: { control: false, description: 'Body content. Put actions in a `<Group justify="flex-end">` at the end.' },
		onClose: { control: false, description: "Called when dismissal is requested. Set `opened` to false to close the dialog." },
	},
} satisfies Meta<typeof Modal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
	args: { size: "md", centered: false, fullScreen: false, radius: "md", padding: "md", xOffset: "16px", yOffset: "16px", withCloseButton: true },
	parameters: { controls: { include: ["opened", "size", "centered", "fullScreen", "radius", "padding", "xOffset", "yOffset", "withCloseButton"] } },
	render: ({ opened, onClose, size, centered, fullScreen, radius, padding, xOffset, yOffset, withCloseButton }) => <ModalPreview {...{ opened, onClose, size, centered, fullScreen, radius, padding, xOffset, yOffset, withCloseButton }} />,
};

export const InteractiveTrigger: Story = {
	render: () => <InteractiveModalDemo />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Zeiteintrag bearbeiten" }));
		const dialog = await screen.findByRole("dialog", { name: "Zeiteintrag bearbeiten" });
		// The open transition starts at opacity 0; wait for it to finish.
		await waitFor(() => expect(dialog).toBeVisible());

		await userEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
	},
};

/** Spy for the confirm action; reset before each run so `toHaveBeenCalledOnce` holds on replay. */
const onConfirm = fn();

export const ConfirmationDialog: Story = {
	beforeEach: () => {
		onConfirm.mockClear();
	},
	render: () => <ConfirmationModalDemo onConfirm={onConfirm} />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Löschen bestätigen" }));
		await screen.findByRole("dialog", { name: "Eintrag löschen" });

		await userEvent.click(screen.getByRole("button", { name: "Löschen" }));
		await expect(onConfirm).toHaveBeenCalledOnce();
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
	},
};

export const OpenedFormDialog: Story = {
	tags: ["!autodocs"],
	render: () => <InteractiveModalDemo initiallyOpen />,
};
