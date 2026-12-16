import { describe, expect, it, vi } from "vitest";

import { ApiError, createApiClient, errorMessage } from "./client";

describe("createApiClient", () => {
	it("does not send a request without a session", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const api = createApiClient({ getToken: () => null, fetch });
		let error: unknown;

		try {
			await api.get("/api/example");
		} catch (err) {
			error = err;
		}

		expect(error).toMatchObject({
			status: 401,
			message: "Keine Sitzung",
			body: { error: "Keine Sitzung" },
		});
		expect(errorMessage(error, "x")).toBe("Keine Sitzung");
		expect(fetch).not.toHaveBeenCalled();
	});

	it("adds a Bearer token and JSON-encodes request bodies", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
		const api = createApiClient({ getToken: () => "session-token", fetch });

		await api.post("/api/example", { value: 1 });
		await api.get("/api/example");

		expect(fetch).toHaveBeenNthCalledWith(
			1,
			"/api/example",
			expect.objectContaining({
				method: "POST",
				headers: { Authorization: "Bearer session-token", "Content-Type": "application/json" },
				body: '{"value":1}',
			}),
		);
		expect(fetch).toHaveBeenNthCalledWith(
			2,
			"/api/example",
			expect.objectContaining({
				method: "GET",
				headers: { Authorization: "Bearer session-token" },
			}),
		);
	});

	it("uses the requested HTTP method for PUT, PATCH, and DELETE", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response("{}", { status: 200 }));
		const api = createApiClient({ getToken: () => "session-token", fetch });

		await api.put("/api/example", { value: 1 });
		await api.patch("/api/example", { value: 2 });
		await api.delete("/api/example");

		expect(fetch.mock.calls.map(([, options]) => options?.method)).toEqual(["PUT", "PATCH", "DELETE"]);
	});

	it("parses successful JSON and returns an empty object for a non-JSON success body", async () => {
		const fetch = vi
			.fn<typeof globalThis.fetch>()
			.mockResolvedValueOnce(new Response('{"value":7}', { status: 200 }))
			.mockResolvedValueOnce(new Response(null, { status: 204 }));
		const api = createApiClient({ getToken: () => "session-token", fetch });

		await expect(api.get("/api/json")).resolves.toEqual({ value: 7 });
		await expect(api.get("/api/empty")).resolves.toEqual({});
	});

	it("exposes the server error and body for non-success responses", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response('{"error":"Es läuft bereits ein Timer."}', { status: 409 }));
		const api = createApiClient({ getToken: () => "session-token", fetch });

		await expect(api.get("/api/timer")).rejects.toMatchObject({
			status: 409,
			message: "Es läuft bereits ein Timer.",
			body: { error: "Es läuft bereits ein Timer." },
		});
	});

	it("uses a status fallback for non-JSON failures", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response("unavailable", { status: 500 }));
		const api = createApiClient({ getToken: () => "session-token", fetch });

		await expect(api.get("/api/example")).rejects.toMatchObject({
			status: 500,
			message: "Anfrage fehlgeschlagen (500)",
			body: {},
		});
	});
});

describe("errorMessage", () => {
	it("prefers an ApiError's server message and otherwise uses the fallback", () => {
		expect(errorMessage(new ApiError(400, "Ungültige Eingabe", { error: "Ungültige Eingabe" }), "Fallback")).toBe("Ungültige Eingabe");
		expect(errorMessage(new ApiError(500, "Serverfehler", {}), "Fallback")).toBe("Fallback");
		expect(errorMessage(new Error("network error"), "Fallback")).toBe("Fallback");
	});
});
