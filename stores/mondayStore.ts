import { create } from "zustand";

import { ApiError, api } from "@/lib/api-client";
import { getMondaySdk } from "@/lib/monday-browser-sdk";
import { realtimeAuth } from "@/lib/supabase/realtime-auth";

import { useUserStore, MondayTheme, mapMondayThemeToAppTheme } from "./userStore";

/**
 * The monday SDK bridge and the app's boot store. Holds the raw monday context
 * and the session token that every other store and API call authenticates with.
 * `initializeMondayContext` is the entry point each page runs on mount. Not persisted.
 */
interface MondayState {
	/** Raw context object returned by the monday SDK. */
	rawContext: any;
	/**
	 * Signed monday session token (JWT) from boot. Reactive, and set only by boot
	 * (null → value), so effects that depend on it never re-run on a refresh.
	 */
	sessionToken: string | null;
	/**
	 * Newer session token from {@link MondayState.refreshSessionToken}, or `null`.
	 * **Non-reactive by convention**: read it only via `getState()`
	 * (`latestSessionToken ?? sessionToken`), never through a selector.
	 */
	latestSessionToken: string | null;
	/**
	 * True once boot has primed (or given up priming) the Realtime token. Realtime
	 * subscribers wait for it, because a channel's join reads the token synchronously.
	 */
	realtimeReady: boolean;
	isLoading: boolean;
	/** True once the initial context + user load has completed. */
	isInitialized: boolean;
	/** True once the `monday.listen("context")` listener has been registered. */
	isListenerSetup: boolean;
	error: string | null;
	/** Current platform theme reported by monday, tracked for theme syncing. */
	mondayTheme: MondayTheme | null;

	/**
	 * Boot the app: fetch context + session token in parallel, populate `userStore`,
	 * authenticate against `/api/auth/monday-user` (which also resolves the monday
	 * user's name/email/photos server-side), and wire up the context listener.
	 * Idempotent once initialized (unless a prior error).
	 */
	initializeMondayContext: () => Promise<void>;
	/**
	 * Fetch a fresh monday session token (single-flight) into `latestSessionToken`.
	 * Never touches the reactive `sessionToken`. Called after a 401 from
	 * `/api/auth/realtime-token`.
	 */
	refreshSessionToken: () => Promise<void>;
	setRawContext: (context: any) => void;
	setLoading: (loading: boolean) => void;
	setError: (error: string | null) => void;
	/** Register the `monday.listen("context")` listener for live theme updates. Idempotent. */
	setupContextListener: () => void;
}

/** Upper bound on how long boot waits for the Realtime token prime. */
const REALTIME_PRIME_TIMEOUT_MS = 3000;

let sessionRefreshInflight: Promise<void> | null = null;

export const useMondayStore = create<MondayState>()((set, get) => ({
	rawContext: null,
	sessionToken: null,
	latestSessionToken: null,
	realtimeReady: false,
	isLoading: true,
	isInitialized: false,
	isListenerSetup: false,
	error: null,
	mondayTheme: null,

	initializeMondayContext: async () => {
		// Prevent multiple initialization calls if already in progress or completed
		if (get().isInitialized && !get().error) {
			return;
		}

		const startTime = Date.now();
		try {
			set({ isLoading: true, error: null });

			// OPTIMIZATION: Fetch context and session token in PARALLEL
			const monday = getMondaySdk();
			const [contextResult, sessionTokenResult] = await Promise.all([monday.get("context"), monday.get("sessionToken")]);

			if (!contextResult?.data?.user) {
				throw new Error("No user found in Monday.com context");
			}

			const sessionToken = sessionTokenResult?.data || null;

			// Update theme first to avoid flicker during rest of initialization
			const mondayTheme = contextResult?.data?.theme as MondayTheme;
			if (mondayTheme) {
				set({ mondayTheme });
				// Also update user store theme for consistency
				useUserStore.setState({ theme: mondayTheme, appTheme: mapMondayThemeToAppTheme(mondayTheme) });
			}

			set({ rawContext: contextResult, sessionToken, latestSessionToken: null, isInitialized: true });

			// Update user store with Monday user info. `email`/`name`/`photoUrls` are
			// filled in below once `/api/auth/monday-user` resolves them server-side
			// (avoids the deprecated client-side `monday.api()` GraphQL call).
			const mondayUser = {
				id: contextResult.data.user.id,
				accountId: contextResult.data.account.id,
				email: null as string | null,
				name: null as string | null,
				photoUrls: null as any,
				isAdmin: contextResult.data.user.isAdmin || false,
				isGuest: contextResult.data.user.isGuest || false,
				isViewOnly: contextResult.data.user.isViewOnly || false,
				countryCode: contextResult.data.user.countryCode || "",
				currentLanguage: contextResult.data.user.currentLanguage || "",
				timeFormat: contextResult.data.user.timeFormat || "24H",
				timeZoneOffset: contextResult.data.user.timeZoneOffset || 0,
			};

			useUserStore.setState({ mondayUser });

			// Authenticate user through API route (creates/finds Supabase user).
			// This also resolves the user's name/email/photos server-side via
			// `getUserDetails` in `lib/monday.ts`.
			const {
				userProfile,
				permissions,
				mondayUser: mondayUserDetails,
				realtime,
			} = await api.post<{
				userProfile: any;
				permissions: any[];
				mondayUser: { email?: string | null; name?: string | null; photo_urls?: any };
				realtime?: { token: string; expiresIn: number };
			}>("/api/auth/monday-user");

			// Prime the Realtime token before any subscriber mounts (they wait for
			// `realtimeReady`, and `supabaseUser` is set only after it). Bounded so boot
			// never stalls on Realtime; on timeout channels join as anon and are
			// recreated once the token is in place.
			if (realtime?.token) {
				let timer: ReturnType<typeof setTimeout> | undefined;
				await Promise.race([realtimeAuth.prime(realtime.token, realtime.expiresIn).catch((err) => console.warn("Realtime token prime failed:", err)), new Promise<void>((resolve) => (timer = setTimeout(resolve, REALTIME_PRIME_TIMEOUT_MS)))]);
				clearTimeout(timer);
			}
			set({ realtimeReady: true });

			// Update user store with Supabase user + the server-resolved monday user details
			useUserStore.setState({
				mondayUser: {
					...mondayUser,
					email: mondayUserDetails?.email ?? null,
					name: mondayUserDetails?.name ?? null,
					photoUrls: mondayUserDetails?.photo_urls ?? null,
				},
				supabaseUser: userProfile,
				permissions: permissions ?? [],
				authenticated: true,
			});

			// If user has a persisted theme preference, apply it
			if (userProfile.theme) {
				const persistedTheme = userProfile.theme as MondayTheme;
				useUserStore.setState({
					theme: persistedTheme,
					appTheme: mapMondayThemeToAppTheme(persistedTheme),
				});
			}

			// Automatically setup context listener after initialization
			get().setupContextListener();
			set({ isLoading: false });
		} catch (err) {
			console.error("Error initializing Monday user:", err);
			set({
				// Realtime then runs as anon (the pre-Phase-4 behavior) instead of never starting.
				realtimeReady: true,
				error: err instanceof ApiError ? "Failed to authenticate user" : err instanceof Error ? err.message : "Unknown error",
				isLoading: false,
			});
		}
	},

	refreshSessionToken: () => {
		if (sessionRefreshInflight) return sessionRefreshInflight;
		const run = (async () => {
			try {
				const result = await getMondaySdk().get("sessionToken");
				const token = result?.data;
				if (typeof token === "string" && token) set({ latestSessionToken: token });
			} finally {
				sessionRefreshInflight = null;
			}
		})();
		sessionRefreshInflight = run;
		return run;
	},

	setRawContext: (context) => set({ rawContext: context }),
	setLoading: (loading) => set({ isLoading: loading }),
	setError: (error) => set({ error }),

	/**
	 * Sets up the monday.listen("context", ...) listener to reactively handle theme changes.
	 * This should be called once during app initialization.
	 */
	setupContextListener: () => {
		if (get().isListenerSetup) {
			return;
		}
		set({ isListenerSetup: true });

		getMondaySdk().listen("context", (res: any) => {
			const contextData = res?.data;
			if (!contextData) {
				return;
			}

			// Update raw context
			set({ rawContext: res });

			// NOTE: We no longer automatically sync the platform theme to the userStore
			// to prevent reversion loops when the user has manually selected a theme.
			// The theme is now primarily managed by the userStore and persisted in the DB.
			const newTheme = contextData.theme as MondayTheme;
			if (newTheme) {
				set({ mondayTheme: newTheme });
			}
		});
	},
}));
