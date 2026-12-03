import { useState } from "react";

import { Button } from "@/components/ui/buttons/Button";
import { Input } from "@/components/ui/forms/Input";
import { Select } from "@/components/ui/forms/Select";
import { Modal } from "@/components/ui/modals/Modal";

import type { ModalProps } from "@/components/ui/modals/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function InteractiveModalDemo({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
	const [open, setOpen] = useState(initiallyOpen);

	return (
		<div style={{ minHeight: initiallyOpen ? "360px" : undefined }}>
			<Button variant="primary" onClick={() => setOpen(true)}>
				Zeiteintrag bearbeiten
			</Button>

			<Modal show={open} onClose={() => setOpen(false)} size="md">
				<Modal.Header>Zeiteintrag bearbeiten</Modal.Header>
				<Modal.Body>
					<div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
						<Select
							label="Rolle"
							defaultValue="dev"
							data={[
								{ value: "dev", label: "Entwicklung" },
								{ value: "design", label: "Screendesign" },
								{ value: "pm", label: "Projektmanagement" },
							]}
						/>
						<Input label="Kommentar" defaultValue="UI-Komponenten in Storybook dokumentiert" />
					</div>
				</Modal.Body>
				<Modal.Footer>
					<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
						<Button variant="outline" onClick={() => setOpen(false)}>
							Abbrechen
						</Button>
						<Button variant="primary" onClick={() => setOpen(false)}>
							Speichern
						</Button>
					</div>
				</Modal.Footer>
			</Modal>
		</div>
	);
}

function ConfirmationModalDemo({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
	const [open, setOpen] = useState(initiallyOpen);

	return (
		<div>
			<Button variant="destructive" onClick={() => setOpen(true)}>
				Löschen bestätigen
			</Button>
			<Modal show={open} onClose={() => setOpen(false)} size="sm">
				<Modal.Header>Eintrag löschen</Modal.Header>
				<Modal.Body>
					<p style={{ marginBottom: "0" }}>Möchtest du diesen Zeiteintrag wirklich löschen? Du kannst die Aktion 5 Sekunden lang rückgängig machen.</p>
				</Modal.Body>
				<Modal.Footer>
					<div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
						<Button variant="outline" onClick={() => setOpen(false)}>
							Abbrechen
						</Button>
						<Button variant="destructive" onClick={() => setOpen(false)}>
							Löschen
						</Button>
					</div>
				</Modal.Footer>
			</Modal>
		</div>
	);
}

const meta: Meta<typeof Modal> = {
	title: "UI/Modals/Modal",
	component: Modal,
	tags: ["autodocs"],
	argTypes: {
		show: { control: "boolean", description: "Whether the modal is visible.", table: { defaultValue: { summary: "false" } } },
		size: { control: "select", options: ["xs", "sm", "md", "lg", "xl"], description: "Modal width preset; CSS lengths are also supported.", table: { defaultValue: { summary: "md" } } },
		centered: { control: "boolean", description: "Centers the modal vertically.", table: { defaultValue: { summary: "false" } } },
		fullScreen: { control: "boolean", description: "Fills the available area, overriding the size preset.", table: { defaultValue: { summary: "false" } } },
		radius: { control: "select", options: ["xs", "sm", "md", "lg", "xl"], description: "Corner radius preset.", table: { defaultValue: { summary: "theme.defaultRadius" } } },
		padding: { control: "select", options: ["xs", "sm", "md", "lg", "xl"], description: "Base modal padding. The custom slots also apply their own spacing.", table: { defaultValue: { summary: "md" } } },
		xOffset: { control: "text", description: "Horizontal offset from the edges.", table: { defaultValue: { summary: "5vw" } } },
		yOffset: { control: "text", description: "Vertical offset when not centered.", table: { defaultValue: { summary: "5vh" } } },
		zIndex: { control: "text", description: "Z-index of the modal.", table: { defaultValue: { summary: "200" } } },
		children: { control: false, description: "Compose the dialog with Modal.Header, Modal.Body, and Modal.Footer." },
		onClose: { control: false, description: "Called when dismissal is requested. Set show to false to close the dialog." },
		withinPortal: { control: false, description: "Renders the modal in a portal. Disabled in the inline preview." },
		trapFocus: { control: false, description: "Keeps keyboard focus inside the open dialog. Disabled in the inline preview." },
		lockScroll: { control: false, description: "Prevents scrolling outside the open dialog. Disabled in the inline preview." },
		returnFocus: { control: false, description: "Restores focus after the dialog closes. Disabled in the inline preview." },
		closeOnEscape: { control: false, description: "Requests dismissal when Escape is pressed. Disabled in the inline preview." },
		closeOnClickOutside: { control: false, description: "Requests dismissal when the overlay is clicked. Disabled in the inline preview." },
	},
};

export default meta;
type Story = StoryObj<typeof Modal>;

function ModalPreview(props: Pick<ModalProps, "show" | "size" | "centered" | "fullScreen" | "radius" | "padding" | "xOffset" | "yOffset">) {
	return (
		<div style={{ height: "300px", overflow: "hidden", transform: "translateZ(0)", borderRadius: "8px", border: "1px dashed var(--theme--border)" }}>
			<Modal {...props} withinPortal={false} trapFocus={false} lockScroll={false} returnFocus={false} closeOnEscape={false} closeOnClickOutside={false}>
				<Modal.Header>Zeiteintrag bearbeiten</Modal.Header>
				<Modal.Body>Inhalt des Dialogs</Modal.Body>
				<Modal.Footer>
					<Button variant="outline">Abbrechen</Button>
					<Button variant="primary">Speichern</Button>
				</Modal.Footer>
			</Modal>
		</div>
	);
}

export const Playground: Story = {
	args: { show: true, size: "md", centered: false, fullScreen: false, radius: "md", padding: "md", xOffset: "16px", yOffset: "16px" },
	parameters: { controls: { include: ["show", "size", "centered", "fullScreen", "radius", "padding", "xOffset", "yOffset", "zIndex"] } },
	render: ({ show, size, centered, fullScreen, radius, padding, xOffset, yOffset, zIndex }) => <ModalPreview {...{ show, size, centered, fullScreen, radius, padding, xOffset, yOffset, zIndex }} />,
};

export const InteractiveTrigger: Story = {
	render: () => <InteractiveModalDemo initiallyOpen={false} />,
};

export const ConfirmationDialog: Story = {
	render: () => <ConfirmationModalDemo initiallyOpen={false} />,
};

export const OpenedFormDialog: Story = {
	tags: ["!autodocs"],
	render: () => <InteractiveModalDemo initiallyOpen={true} />,
};
