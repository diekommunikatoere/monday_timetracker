-- Rollback for 052. NOT in migrations/. Revert the app commit first; the functions
-- may also just stay, unused.

SET lock_timeout = '2s';

DROP FUNCTION IF EXISTS public.get_board_tasks(text);
DROP FUNCTION IF EXISTS public.upsert_monday_items(jsonb);
COMMENT ON COLUMN public.column_sync_config.last_synced_at IS NULL;
