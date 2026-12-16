"use client";

import { useMondayStore } from "@/stores/mondayStore";

import { ApiError, createApiClient, errorMessage } from "./client";

export const api = createApiClient({
	getToken: () => useMondayStore.getState().sessionToken,
});

export { ApiError, errorMessage };
export type { ApiClient } from "./client";
