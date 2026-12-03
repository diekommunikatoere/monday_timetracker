import { useState } from "react";

import { Pagination } from "@/components/ui/tables/Pagination";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function ControlledPagination({ total = 12, initialValue = 1 }: { total?: number; initialValue?: number }) {
	const [page, setPage] = useState(initialValue);

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
			<Pagination total={total} value={page} onChange={setPage} withEdges />
			<span style={{ fontSize: "var(--font--size-xs)", color: "var(--theme--muted-foreground)" }}>
				Seite {page} von {total}
			</span>
		</div>
	);
}

const meta: Meta<typeof Pagination> = {
	title: "UI/Tables/Pagination",
	component: Pagination,
	tags: ["autodocs"],
	args: {
		total: 10,
		defaultValue: 1,
	},
};

export default meta;
type Story = StoryObj<typeof Pagination>;

export const Interactive: Story = {
	render: () => <ControlledPagination total={12} initialValue={4} />,
};

export const FewPages: Story = {
	args: {
		total: 3,
		defaultValue: 2,
	},
};

export const Disabled: Story = {
	args: {
		total: 8,
		defaultValue: 3,
		disabled: true,
	},
};
