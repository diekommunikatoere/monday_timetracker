import { NextResponse } from "next/server";

import { withCaller } from "@/lib/caller";
import { getConnectedBoards } from "@/lib/monday";

export const POST = withCaller(async (req) => {
	const { boardIds } = await req.json();

	const boards = await getConnectedBoards(boardIds || []);

	return NextResponse.json({ boards });
});
