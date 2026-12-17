"use client";

import { useMondayStore } from "@/stores/mondayStore";

import { ApiError, createApiClient, errorMessage } from "./client";

export const api = createApiClient({
	// `latestSessionToken` is a refreshed token (non-reactive); fall back to boot's.
	getToken: () => {
		const state = useMondayStore.getState();
		return state.latestSessionToken ?? state.sessionToken;
	},
});

export { ApiError, errorMessage };
export type { ApiClient } from "./client";
