-- Migration: 050_users_time_by_role_drafts.sql
-- Description: get_users_time_by_role also returns draft (parked) time, flagged
--              by a new is_draft column, for the Auswertung "Entwürfe" column.
--
-- Context: Auswertung (components/dashboard/analytics/AuswertungTable.tsx) now
-- shows Mitarbeiter | Fakturierbar | Nicht fakturierbar | Entwürfe | Gesamt,
-- and Gesamt includes drafts. The function used to sum finalized entries only;
-- it now sums finalized and parked entries and groups them apart, so the same
-- user+role can come back twice (is_draft = false / true). The bucketing stays
-- in TypeScript (lib/auswertung/loader.ts), as in 041.
--
-- The return type changes, so the function is dropped and recreated (CREATE OR
-- REPLACE cannot change a RETURNS TABLE). The 036 security posture (search_path
-- pin + service_role-only grant) is re-applied exactly as in 041.

DROP FUNCTION IF EXISTS public.get_users_time_by_role(timestamptz, timestamptz);

CREATE FUNCTION public.get_users_time_by_role(
    p_start_date TIMESTAMPTZ DEFAULT NULL,
    p_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    user_id UUID,
    role_id UUID,
    role_name TEXT,
    role_color_hex TEXT,
    hourly_rate NUMERIC,
    is_draft BOOLEAN,
    total_seconds BIGINT,
    entry_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        te.user_id,
        te.role_id,
        r.name AS role_name,
        r.color_hex::TEXT AS role_color_hex,
        r.hourly_rate AS hourly_rate,
        (te.timer_state = 'parked') AS is_draft,
        COALESCE(SUM(te.duration), 0)::BIGINT AS total_seconds,
        COUNT(te.id)::BIGINT AS entry_count
    FROM public.time_entry te
    LEFT JOIN public.role r ON te.role_id = r.id
    WHERE te.timer_state IN ('finalized', 'parked')
      AND te.deleted_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.monday_item mi_del
          WHERE mi_del.id = te.item_id AND mi_del.deleted_at IS NOT NULL
      )
      AND (p_start_date IS NULL OR te.start_time >= p_start_date)
      AND (p_end_date IS NULL OR te.start_time <= p_end_date)
    GROUP BY te.user_id, te.role_id, r.name, r.color_hex, r.hourly_rate, (te.timer_state = 'parked')
    ORDER BY 1, total_seconds DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.get_users_time_by_role(p_start_date timestamptz, p_end_date timestamptz) SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.get_users_time_by_role(p_start_date timestamptz, p_end_date timestamptz) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_users_time_by_role(p_start_date timestamptz, p_end_date timestamptz) TO service_role;

-- The 041 partial index only covered finalized rows; widen its predicate to the
-- function's new filter so the per-user start_time range scan still uses it.
DROP INDEX IF EXISTS public.idx_time_entry_user_start_time;
CREATE INDEX idx_time_entry_user_start_time
    ON public.time_entry (user_id, start_time)
    WHERE timer_state IN ('finalized', 'parked') AND deleted_at IS NULL;
