import { NextResponse } from "next/server";

export class HttpError extends Error {
	constructor(
		readonly statusCode: number,
		message: string,
		readonly extra?: Record<string, unknown>,
	) {
		super(message);
		this.name = "HttpError";
	}
}

export function toErrorResponse(err: unknown): NextResponse {
	if (err instanceof HttpError) {
		return NextResponse.json({ error: err.message, ...err.extra }, { status: err.statusCode });
	}

	if (err && typeof err === "object" && "statusCode" in err && typeof (err as { statusCode: unknown }).statusCode === "number") {
		const statusCode = (err as { statusCode: number }).statusCode;
		const message = err instanceof Error ? err.message : "message" in err && typeof (err as { message: unknown }).message === "string" ? (err as { message: string }).message : "Interner Serverfehler";
		return NextResponse.json({ error: message }, { status: statusCode });
	}

	console.error(err);
	return NextResponse.json({ error: "Interner Serverfehler" }, { status: 500 });
}
