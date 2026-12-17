-- Rollback for 053. NOT in migrations/. Revert the app commit first (before 054
-- the client then falls back to anon). After 054, apply the 054 rollback first.

SET lock_timeout = '2s';

DROP POLICY IF EXISTS "time_entry_select_same_account" ON public.time_entry;
DROP POLICY IF EXISTS "monday_item_select_authenticated" ON public.monday_item;
DROP FUNCTION IF EXISTS private.is_profile_in_jwt_account(uuid);
DROP SCHEMA IF EXISTS private;
