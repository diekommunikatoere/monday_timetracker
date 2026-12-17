-- 051: rollup RPCs resolve the child-item set once, drop the stale timer_finalize
-- overload, drop redundant/unused indexes and no-op policies.
--
-- Rollup RPCs: `item = ANY(ids) OR item IN (children of ids)` forced a seq scan of
-- time_entry plus a hash of all monday_item. Resolving the children first lets the
-- planner use the partial index idx_time_entry_item_id. Results are identical:
-- id is the PK, so "mi_p.parent_item_id IN p" <=> "te.item_id IN non-trashed children of p".
--
-- Lock safety: each statement is cheap, cold objects come first, time_entry /
-- monday_item indexes last.

SET lock_timeout = '2s';

-- 1b. Stale 14-arg overload (the 15-arg one with p_keep_draft is the live one).
DROP FUNCTION IF EXISTS public.timer_finalize(uuid, uuid, text, text, text, text, uuid, text, text, text, text, integer, timestamptz, timestamptz);

-- 1a. Rollup RPCs.
CREATE OR REPLACE FUNCTION public.get_item_total_time(p_item_ids text[], p_user_id uuid DEFAULT NULL::uuid, p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_item_ids text[];
BEGIN
    v_item_ids := p_item_ids || ARRAY(
        SELECT mi.id FROM public.monday_item mi
        WHERE mi.parent_item_id = ANY(p_item_ids)
          AND mi.deleted_at IS NULL
    );

    RETURN COALESCE(
        (SELECT SUM(te.duration)
         FROM public.time_entry te
         WHERE te.item_id = ANY(v_item_ids)
           AND te.timer_state = 'finalized'
           AND te.deleted_at IS NULL
           AND NOT EXISTS (
               SELECT 1 FROM public.monday_item mi_del
               WHERE mi_del.id = te.item_id AND mi_del.deleted_at IS NOT NULL
           )
           AND (p_user_id IS NULL OR te.user_id = p_user_id)
           AND (p_start_date IS NULL OR te.start_time >= p_start_date)
           AND (p_end_date IS NULL OR te.start_time <= p_end_date)),
        0
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_item_time_by_role(p_item_ids text[], p_user_id uuid DEFAULT NULL::uuid, p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(role_id uuid, role_name text, total_seconds bigint, entry_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_item_ids text[];
BEGIN
    v_item_ids := p_item_ids || ARRAY(
        SELECT mi.id FROM public.monday_item mi
        WHERE mi.parent_item_id = ANY(p_item_ids)
          AND mi.deleted_at IS NULL
    );

    RETURN QUERY
    SELECT
        te.role_id,
        r.name as role_name,
        COALESCE(SUM(te.duration), 0)::BIGINT as total_seconds,
        COUNT(te.id)::BIGINT as entry_count
    FROM public.time_entry te
    LEFT JOIN public.role r ON te.role_id = r.id
    WHERE te.item_id = ANY(v_item_ids)
      AND te.timer_state = 'finalized'
      AND te.deleted_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.monday_item mi_del
          WHERE mi_del.id = te.item_id AND mi_del.deleted_at IS NOT NULL
      )
      AND (p_user_id IS NULL OR te.user_id = p_user_id)
      AND (p_start_date IS NULL OR te.start_time >= p_start_date)
      AND (p_end_date IS NULL OR te.start_time <= p_end_date)
      AND te.role_id IS NOT NULL
    GROUP BY te.role_id, r.name
    ORDER BY total_seconds DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.calculate_remaining_budget(p_board_id text, p_item_ids text[], p_budget_amount numeric, p_user_id uuid DEFAULT NULL::uuid, p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(budget_amount numeric, total_cost numeric, remaining_budget numeric, utilization_percent numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_total_cost NUMERIC := 0;
    v_remaining NUMERIC;
    v_utilization NUMERIC;
    v_item_ids text[];
BEGIN
    v_item_ids := p_item_ids || ARRAY(
        SELECT mi.id FROM public.monday_item mi
        WHERE mi.parent_item_id = ANY(p_item_ids)
          AND mi.deleted_at IS NULL
    );

    SELECT COALESCE(SUM(
        (te.duration / 3600.0) * COALESCE(
            bro.hourly_rate,
            r.hourly_rate,
            0
        )
    ), 0) INTO v_total_cost
    FROM public.time_entry te
    LEFT JOIN public.role r ON te.role_id = r.id
    LEFT JOIN public.board_role_override bro ON (
        bro.board_id = te.board_id
        AND bro.role_id = te.role_id
        AND bro.is_enabled = true
    )
    WHERE te.item_id = ANY(v_item_ids)
      AND te.timer_state = 'finalized'
      AND te.deleted_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.monday_item mi_del
          WHERE mi_del.id = te.item_id AND mi_del.deleted_at IS NOT NULL
      )
      AND (p_user_id IS NULL OR te.user_id = p_user_id)
      AND (p_start_date IS NULL OR te.start_time >= p_start_date)
      AND (p_end_date IS NULL OR te.start_time <= p_end_date);

    v_remaining := p_budget_amount - v_total_cost;
    v_utilization := CASE
        WHEN p_budget_amount > 0 THEN (v_total_cost / p_budget_amount) * 100
        ELSE 0
    END;

    RETURN QUERY SELECT p_budget_amount, v_total_cost, v_remaining, v_utilization;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_items_time_by_role(p_item_ids text[], p_user_id uuid DEFAULT NULL::uuid, p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(item_id text, role_id uuid, role_name text, total_seconds bigint, total_cost numeric, entry_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_item_ids text[];
BEGIN
    v_item_ids := p_item_ids || ARRAY(
        SELECT mi.id FROM public.monday_item mi
        WHERE mi.parent_item_id = ANY(p_item_ids)
          AND mi.deleted_at IS NULL
    );

    RETURN QUERY
    SELECT
        CASE WHEN te.item_id = ANY(p_item_ids) THEN te.item_id ELSE mi_p.parent_item_id END AS item_id,
        te.role_id,
        r.name AS role_name,
        COALESCE(SUM(te.duration), 0)::BIGINT AS total_seconds,
        COALESCE(SUM(
            (te.duration / 3600.0) * COALESCE(
                bro.hourly_rate,
                r.hourly_rate,
                0
            )
        ), 0) AS total_cost,
        COUNT(te.id)::BIGINT AS entry_count
    FROM public.time_entry te
    LEFT JOIN public.role r ON te.role_id = r.id
    LEFT JOIN public.board_role_override bro ON (
        bro.board_id = te.board_id
        AND bro.role_id = te.role_id
        AND bro.is_enabled = true
    )
    LEFT JOIN public.monday_item mi_p ON mi_p.id = te.item_id AND mi_p.deleted_at IS NULL
    WHERE te.item_id = ANY(v_item_ids)
      AND te.timer_state = 'finalized'
      AND te.deleted_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.monday_item mi_del
          WHERE mi_del.id = te.item_id AND mi_del.deleted_at IS NOT NULL
      )
      AND (p_user_id IS NULL OR te.user_id = p_user_id)
      AND (p_start_date IS NULL OR te.start_time >= p_start_date)
      AND (p_end_date IS NULL OR te.start_time <= p_end_date)
    GROUP BY CASE WHEN te.item_id = ANY(p_item_ids) THEN te.item_id ELSE mi_p.parent_item_id END, te.role_id, r.name
    ORDER BY 1, total_seconds DESC;
END;
$function$;

-- 1d. No-op policies. monday_webhook's uses auth.uid() (would match profile ids once
-- authenticated JWTs are minted); the monday_group service_role policy is redundant
-- because service_role bypasses RLS. The monday_group authenticated read policy stays.
DROP POLICY IF EXISTS "Admin can do everything on monday_webhook" ON public.monday_webhook;
DROP POLICY IF EXISTS "Allow full access to monday_group for service role" ON public.monday_group;

-- 1c. Redundant or unused indexes. Small tables first, time_entry / monday_item last.
DROP INDEX IF EXISTS public.idx_board_config_board_id;
DROP INDEX IF EXISTS public.idx_role_name;
DROP INDEX IF EXISTS public.idx_user_profiles_monday_user_id;
DROP INDEX IF EXISTS public.idx_monday_group_board;
DROP INDEX IF EXISTS public.idx_board_role_override_board;
DROP INDEX IF EXISTS public.idx_column_sync_board;
DROP INDEX IF EXISTS public.idx_time_entry_synced_to_monday;
DROP INDEX IF EXISTS public.idx_time_entry_created_at;
DROP INDEX IF EXISTS public.idx_time_entry_user_id;
DROP INDEX IF EXISTS public.idx_monday_item_board_id;
