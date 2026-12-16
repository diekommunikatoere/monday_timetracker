import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getItemDetails } from "@/lib/monday";

export const GET = withCaller(async (request) => {
	const { searchParams } = new URL(request.url);
	const itemId = searchParams.get("itemId");

	if (!itemId) {
		return NextResponse.json({ error: "itemId is required" }, { status: 400 });
	}

	const details = await getItemDetails(itemId);

	if (!details) {
		return NextResponse.json({ error: "Item not found" }, { status: 404 });
	}

	return NextResponse.json(details);
});
