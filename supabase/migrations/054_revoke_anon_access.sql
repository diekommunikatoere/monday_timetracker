-- 054: revoke anon access; authenticated gets SELECT on the three Realtime tables only.
--
-- Subtractive. Apply only after the Phase 4 gates pass (every deployment on the
-- Phase 3 build, no anon REST traffic, no anon statements, no anon Realtime
-- subscriptions, old builds gone). Generate the rollback snapshot with
-- supabase/pending/054_generate_rollback.sql right before applying.
--
-- Lock safety: monday_column and the role / monday_board policies first, then
-- grants and default privileges, the monday_item / time_entry policy drops last.

-- Supabase CLI 3.x does not wrap a migration in a transaction: keep 054 atomic.
BEGIN;
SET LOCAL lock_timeout = '2s';

-- Dead cache table (0 rows ever; its route was deleted in 052). Abort if it has data.
LOCK TABLE public.monday_column IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.monday_column) THEN
        RAISE EXCEPTION 'monday_column not empty, aborting';
    END IF;
END $$;
DROP TABLE public.monday_column;

-- public-role (anon + authenticated) read-all policies.
DROP POLICY IF EXISTS "Roles are viewable by all" ON public.role;
DROP POLICY IF EXISTS "Monday boards are viewable by all" ON public.monday_board;

-- Grants: nothing for anon; authenticated reads only what browser Realtime needs.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT SELECT ON public.time_entry, public.monday_item, public.monday_group TO authenticated;

-- Default privileges for objects postgres creates in public (migrations run as
-- postgres). supabase_admin's default-ACL rows in public cannot be changed by
-- postgres; acceptable because migrations never create objects as supabase_admin.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
-- The built-in PUBLIC execute grant is global; a per-schema revoke cannot remove it.
-- Side effect: future functions postgres creates in any schema are owner-only
-- until granted explicitly.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DROP POLICY IF EXISTS "Monday items are viewable by all" ON public.monday_item;
DROP POLICY IF EXISTS "Users can view own time entries" ON public.time_entry;

COMMIT;
