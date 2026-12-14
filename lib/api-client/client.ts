export class ApiError extends Error {
	readonly status: number;
	readonly body: unknown;

	constructor(status: number, message: string, body: unknown) {
		super(message);
		this.name = "ApiError";
		this.status = status;
		this.body = body;
	}
}

export interface ApiClient {
	get<T>(path: string): Promise<T>;
	post<T>(path: string, body?: unknown): Promise<T>;
	put<T>(path: string, body?: unknown): Promise<T>;
	patch<T>(path: string, body?: unknown): Promise<T>;
	delete<T>(path: string): Promise<T>;
	hasSession(): boolean;
}

interface ApiClientDependencies {
	getToken: () => string | null;
	fetch?: typeof globalThis.fetch;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function serverError(body: unknown): string | null {
	if (!isRecord(body) || typeof body.error !== "string" || !body.error) return null;
	return body.error;
}

export function createApiClient({ getToken, fetch: fetcher = globalThis.fetch }: ApiClientDependencies): ApiClient {
	async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
		const token = getToken();
		if (!token) {
			throw new ApiError(401, "Keine Sitzung", { error: "Keine Sitzung" });
		}

		const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
		const options: RequestInit = { method, headers };
		if (body !== undefined) {
			headers["Content-Type"] = "application/json";
			options.body = JSON.stringify(body);
		}

		const response = await fetcher(path, options);
		const data: unknown = await response.json().catch(() => ({}));

		if (!response.ok) {
			throw new ApiError(response.status, serverError(data) ?? `Anfrage fehlgeschlagen (${response.status})`, data);
		}

		return data as T;
	}

	return {
		get: <T>(path: string) => request<T>("GET", path),
		post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
		put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
		patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
		delete: <T>(path: string) => request<T>("DELETE", path),
		hasSession: () => !!getToken(),
	};
}

export function errorMessage(err: unknown, fallback: string): string {
	return err instanceof ApiError ? (serverError(err.body) ?? fallback) : fallback;
}
