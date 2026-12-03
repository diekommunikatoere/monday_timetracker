// .storybook/mocks/monday-browser-sdk.ts
// Deterministic Storybook stub for getMondaySdk() so stores never block on iframe postMessage.

import type { MondayClientSdk } from "monday-sdk-js";

const mockContext = {
	data: {
		theme: "light",
		account: { id: "storybook-account" },
		user: {
			id: "storybook-monday-user",
			isAdmin: false,
			isGuest: false,
			isViewOnly: false,
			countryCode: "DE",
			currentLanguage: "de",
			timeFormat: "24H",
			timeZoneOffset: 1,
		},
	},
};

const mockMondaySdk = {
	get: async (type: string) => {
		if (type === "context") {
			return mockContext;
		}
		if (type === "sessionToken") {
			return { data: null };
		}
		return { data: null };
	},
	listen: () => () => {},
	execute: async () => ({ data: null }),
	api: async () => ({ data: {} }),
} as unknown as MondayClientSdk;

export function getMondaySdk(): MondayClientSdk {
	return mockMondaySdk;
}
