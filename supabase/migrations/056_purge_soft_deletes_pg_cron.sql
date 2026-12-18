-- 056: run the soft-delete purge inside Postgres (pg_cron) instead of the HTTP cron route.
-- Rollback: supabase/rollbacks/056_purge_soft_deletes_pg_cron.down.sql (purged rows cannot be restored).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.purge_expired_soft_deletes()
RETURNS TABLE (purged_entries bigint, purged_items bigint, purged_item_entries bigint)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
SET lock_timeout = '30s'
AS $$
DECLARE
    v_item_ids text[];     -- monday_item.id / time_entry.item_id are text
    v_active bigint;
    v_entries bigint;
    v_items bigint;
    v_item_entries bigint;
BEGIN
    -- Soft-deleted entries: kept 7 days for undo and a future trash view.
    DELETE FROM public.time_entry
    WHERE deleted_at < now() - interval '7 days';
    GET DIAGNOSTICS v_entries = ROW_COUNT;

    -- monday items trashed > 31 days ago (monday keeps its trash 30 days). Lock them so a
    -- concurrent restore webhook waits; delete their entries first (item_id is ON DELETE SET NULL).
    v_item_ids := ARRAY(
        SELECT id FROM public.monday_item
        WHERE deleted_at < now() - interval '31 days'
        FOR UPDATE
    );

    SELECT count(*) INTO v_active FROM public.time_entry
    WHERE item_id = ANY (v_item_ids) AND timer_state IN ('running', 'paused');
    IF v_active > 0 THEN
        RAISE WARNING 'purge_expired_soft_deletes: deleting % running/paused timers on purged items', v_active;
    END IF;

    DELETE FROM public.time_entry WHERE item_id = ANY (v_item_ids);
    GET DIAGNOSTICS v_item_entries = ROW_COUNT;

    DELETE FROM public.monday_item WHERE id = ANY (v_item_ids);
    GET DIAGNOSTICS v_items = ROW_COUNT;

    RAISE LOG 'purge_expired_soft_deletes: % entries, % items, % item entries', v_entries, v_items, v_item_entries;
    RETURN QUERY SELECT v_entries, v_items, v_item_entries;
END
$$;

COMMENT ON FUNCTION public.purge_expired_soft_deletes() IS
    'Nightly pg_cron job (056): hard-deletes time entries soft-deleted > 7 days ago and monday items trashed > 31 days ago with their entries.';

REVOKE ALL ON FUNCTION public.purge_expired_soft_deletes() FROM PUBLIC, anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.purge_trashed_monday_items(integer);

-- Legacy pg_net job that called /api/cron/cleanup-soft-deletes, and the run history that
-- still holds the (rotated) Bearer secret of the old HTTP jobs.
SELECT cron.unschedule(jobid) FROM cron.job WHERE command LIKE '%/api/cron/cleanup-soft-deletes%';
DELETE FROM cron.job_run_details WHERE command LIKE '%Bearer %';

SELECT cron.schedule('purge-expired-soft-deletes', '15 0 * * *', 'SELECT public.purge_expired_soft_deletes()');

COMMIT;
