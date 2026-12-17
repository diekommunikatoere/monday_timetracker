// lib/supabase/client.ts
// Browser-side Supabase client for Realtime only. All DB reads and writes go
// through the server API (supabaseAdmin in lib/supabase/server.ts).

import { createClient } from "@supabase/supabase-js";

import { realtimeAuth } from "./realtime-auth";

import type { Database } from "@/types/database";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!;

/**
 * Browser Supabase client for **Realtime subscriptions only**.
 *
 * Realtime authenticates with a short-lived, server-minted JWT (`role:
 * authenticated`, `sub` = profile id, `account_id`) from {@link realtimeAuth};
 * until one is available it falls back to the publishable key (anon). RLS
 * policies scope what each token receives. Do not use it for reads or writes:
 * those go through the server API and `supabaseAdmin`.
 *
 * Subscribe through `subscribeResilient` in `./resilient-channel.ts`, not
 * `supabase.channel(...)` directly: it recreates channels the server closed
 * (token expiry), re-joins anon channels once a JWT arrives, and avoids topic reuse.
 *
 * **Never import this into server-side code** (`app/api/`, `lib/database.ts`, etc.).
 *
 * With the `accessToken` option set, `supabase.auth` is unavailable (it throws).
 */
export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
	// A closure: supabase-js calls this with `this` bound to the client.
	accessToken: () => realtimeAuth.get(),
	auth: {
		autoRefreshToken: false,
		persistSession: false,
		detectSessionInUrl: false,
	},
});

// realtime-js re-reads the token on every heartbeat (~25 s) and pushes it to joined
// channels; after the boot prime, push it right away.
realtimeAuth.onPrime(() => supabase.realtime.setAuth());
