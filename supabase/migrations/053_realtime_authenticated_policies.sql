-- 053: SELECT policies for authenticated Realtime (server-minted ES256 JWTs).
--
-- The server mints a short-lived JWT per user: sub = user_profiles.id,
-- role = authenticated, account_id = user_profiles.monday_account_id. Browser
-- Realtime (postgres_changes) joins with it instead of the publishable (anon) key.
--
-- Additive: the existing public-role policies stay until 054, so old clients keep
-- working as anon in the meantime.

SET lock_timeout = '2s';

-- Private helper schema (not exposed through the Data API).
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- True when p_user_id belongs to the monday account in the caller's JWT. SECURITY
-- DEFINER so the policy does not need a SELECT policy on user_profiles.
CREATE OR REPLACE FUNCTION private.is_profile_in_jwt_account(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.user_profiles up
        WHERE up.id = p_user_id
          AND up.monday_account_id = (auth.jwt() ->> 'account_id')
    );
$function$;

REVOKE ALL ON FUNCTION private.is_profile_in_jwt_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_profile_in_jwt_account(uuid) TO authenticated;

-- monday_group already has an authenticated read policy.
CREATE POLICY "monday_item_select_authenticated" ON public.monday_item
    FOR SELECT TO authenticated USING (true);

-- Account-scoped: covers colleagues' entries, which the sidebar needs.
CREATE POLICY "time_entry_select_same_account" ON public.time_entry
    FOR SELECT TO authenticated USING (private.is_profile_in_jwt_account(user_id));
