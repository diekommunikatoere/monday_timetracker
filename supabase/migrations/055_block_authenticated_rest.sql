-- 055: block the Data API (PostgREST REST + GraphQL) for user tokens.
--
-- A minted Realtime JWT (role authenticated) is also accepted by PostgREST. The
-- browser only needs Realtime, which does not go through PostgREST, so a
-- db_pre_request hook refuses every request that runs as `authenticated`.
-- anon has no grants since 054; service_role (supabaseAdmin) is unaffected.
--
-- The hook checks current_user, not JWT claims: PostgREST switches to the
-- request role before calling it. If a role cannot execute the hook, EVERY
-- request from that role fails (all supabaseAdmin traffic included), hence the
-- grant assertion below.
--
-- Rollback (instant): supabase/rollbacks/055_block_authenticated_rest.down.sql.
-- Never drop or rename the function before that reset has been reloaded.

-- Supabase CLI 3.x does not wrap a migration in a transaction: keep 055 atomic.
-- NOTIFY is delivered on COMMIT, so PostgREST reloads only after everything applied.
BEGIN;
SET LOCAL lock_timeout = '2s';

CREATE OR REPLACE FUNCTION private.deny_authenticated_rest()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF current_user = 'authenticated' THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Data API disabled for user tokens';
    END IF;
END
$$;

COMMENT ON FUNCTION private.deny_authenticated_rest() IS
    'PostgREST db_pre_request hook (055): refuses requests running as authenticated. Reset pgrst.db_pre_request on authenticator before changing or dropping it.';

REVOKE ALL ON FUNCTION private.deny_authenticated_rest() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.deny_authenticated_rest() TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO anon, service_role;

DO $$
BEGIN
    IF NOT (has_schema_privilege('service_role', 'private', 'USAGE')
        AND has_schema_privilege('anon', 'private', 'USAGE')
        AND has_schema_privilege('authenticated', 'private', 'USAGE')
        AND has_function_privilege('service_role', 'private.deny_authenticated_rest()', 'EXECUTE')
        AND has_function_privilege('anon', 'private.deny_authenticated_rest()', 'EXECUTE')
        AND has_function_privilege('authenticated', 'private.deny_authenticated_rest()', 'EXECUTE'))
    THEN
        RAISE EXCEPTION 'pre-request grants missing';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles r, unnest(r.rolconfig) c
               WHERE r.rolname = 'authenticator' AND c LIKE 'pgrst.%') THEN
        RAISE EXCEPTION 'authenticator already has a pgrst.* setting';
    END IF;
END
$$;

ALTER ROLE authenticator SET pgrst.db_pre_request = 'private.deny_authenticated_rest';
NOTIFY pgrst, 'reload config';

COMMIT;
