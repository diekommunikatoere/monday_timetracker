-- Rollback for 056. NOT in migrations/.
-- After this rollback, nothing purges until someone git-reverts the app code and sets up a new caller.
-- Never recreate a pg_net job with a secret in its command.
-- Purged rows cannot be restored. Finalized and parked entries keep a full to_jsonb(OLD) copy
-- in time_entry_log (action = 'hard_delete').
-- Then: supabase migration repair --status reverted 056 --remote

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'purge-expired-soft-deletes';
DROP FUNCTION IF EXISTS public.purge_expired_soft_deletes();

CREATE OR REPLACE FUNCTION public.purge_trashed_monday_items(p_days INTEGER DEFAULT 31)
RETURNS TABLE (
    purged_items BIGINT,
    purged_time_entries BIGINT
) AS $$
DECLARE
    v_cutoff TIMESTAMPTZ := now() - make_interval(days => p_days);
    v_items BIGINT;
    v_entries BIGINT;
BEGIN
    WITH purgeable AS (
        SELECT id FROM public.monday_item
        WHERE deleted_at IS NOT NULL
          AND deleted_at < v_cutoff
    ),
    deleted_entries AS (
        DELETE FROM public.time_entry
        WHERE item_id IN (SELECT id FROM purgeable)
        RETURNING 1
    )
    SELECT count(*) INTO v_entries FROM deleted_entries;

    DELETE FROM public.monday_item
    WHERE deleted_at IS NOT NULL
      AND deleted_at < v_cutoff;
    GET DIAGNOSTICS v_items = ROW_COUNT;

    RETURN QUERY SELECT v_items, v_entries;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION public.purge_trashed_monday_items(INTEGER) IS
    'Permanently deletes monday_items trashed more than p_days ago (default 31) and '
    'their time entries. Intended to run from the cleanup cron.';

ALTER FUNCTION public.purge_trashed_monday_items(p_days integer) SET search_path = public, pg_temp;
REVOKE EXECUTE ON FUNCTION public.purge_trashed_monday_items(p_days integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_trashed_monday_items(p_days integer) TO service_role;
