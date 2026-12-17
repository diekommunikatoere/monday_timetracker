-- Rollback for 055. NOT in migrations/. Takes effect as soon as PostgREST reloads.
-- Then: supabase migration repair --status reverted 055 --remote
ALTER ROLE authenticator RESET pgrst.db_pre_request;
NOTIFY pgrst, 'reload config';

-- Optional cleanup, only after the reset above has been reloaded:
-- REVOKE USAGE ON SCHEMA private FROM anon, service_role;
-- DROP FUNCTION private.deny_authenticated_rest();
