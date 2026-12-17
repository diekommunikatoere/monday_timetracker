-- Rollback for 051. NOT in migrations/: the CLI never applies it. Run manually
-- (`supabase db query --remote -f ...`). Restores the pre-051 function bodies,
-- the 14-arg timer_finalize overload, the 10 indexes and the 2 policies.

SET lock_timeout = '2s';

-- Old rollup bodies (item = ANY(ids) OR child-of subquery).
CREATE OR REPLACE FUNCTION public.get_item_total_time(p_item_ids text[], p_user_id uuid DEFAULT NULL::uuid, p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN COALESCE(
        (SELECT SUM(te.duration)
         FROM public.time_entry te
         WHERE (te.item_id = ANY(p_item_ids)
                OR te.item_id IN (
                    SELECT mi.id FROM public.monday_item mi
                    WHERE mi.parent_item_id = ANY(p_item_ids)
                      AND mi.deleted_at IS NULL
                ))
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
BEGIN
    RETURN QUERY
    SELECT
        te.role_id,
        r.name as role_name,
        COALESCE(SUM(te.duration), 0)::BIGINT as total_seconds,
        COUNT(te.id)::BIGINT as entry_count
    FROM public.time_entry te
    LEFT JOIN public.role r ON te.role_id = r.id
    WHERE (te.item_id = ANY(p_item_ids)
           OR te.item_id IN (
               SELECT mi.id FROM public.monday_item mi
               WHERE mi.parent_item_id = ANY(p_item_ids)
                 AND mi.deleted_at IS NULL
           ))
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
BEGIN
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
    WHERE (te.item_id = ANY(p_item_ids)
           OR te.item_id IN (
               SELECT mi.id FROM public.monday_item mi
               WHERE mi.parent_item_id = ANY(p_item_ids)
                 AND mi.deleted_at IS NULL
           ))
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
BEGIN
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
    WHERE (te.item_id = ANY(p_item_ids) OR mi_p.parent_item_id = ANY(p_item_ids))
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

-- Stale 14-arg timer_finalize overload.
CREATE OR REPLACE FUNCTION public.timer_finalize(p_user_id uuid, p_entry_id uuid, p_task_name text DEFAULT NULL::text, p_comment text DEFAULT NULL::text, p_board_id text DEFAULT NULL::text, p_item_id text DEFAULT NULL::text, p_role_id uuid DEFAULT NULL::uuid, p_board_name text DEFAULT NULL::text, p_item_name text DEFAULT NULL::text, p_parent_item_id text DEFAULT NULL::text, p_parent_item_name text DEFAULT NULL::text, p_duration integer DEFAULT NULL::integer, p_start_time timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end_time timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS time_entry
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_entry          public.time_entry;
    v_seg_total      numeric;
    v_start_time     timestamptz;
    v_end_time       timestamptz;
    v_total_duration numeric;
BEGIN
    -- 1. Bootstrap missing monday dimension rows so the time_entry FKs resolve.
    --    DO NOTHING: never overwrite an existing (webhook-maintained) name.
    IF p_board_id IS NOT NULL AND p_board_name IS NOT NULL THEN
        INSERT INTO public.monday_board (id, name)
        VALUES (p_board_id, p_board_name)
        ON CONFLICT (id) DO NOTHING;
    END IF;

    IF p_item_id IS NOT NULL AND p_item_name IS NOT NULL THEN
        INSERT INTO public.monday_item (id, name, board_id, parent_item_id)
        VALUES (p_item_id, p_item_name, p_board_id, p_parent_item_id)
        ON CONFLICT (id) DO NOTHING;
    END IF;

    IF p_parent_item_id IS NOT NULL AND p_parent_item_name IS NOT NULL THEN
        INSERT INTO public.monday_item (id, name, board_id)
        VALUES (p_parent_item_id, p_parent_item_name, p_board_id)
        ON CONFLICT (id) DO NOTHING;
    END IF;

    -- 2. Close the open segment and total tracked time from segments (seconds).
    UPDATE public.timer_segment SET end_time = now()
     WHERE entry_id = p_entry_id AND end_time IS NULL;

    SELECT COALESCE(SUM(EXTRACT(epoch FROM (COALESCE(seg.end_time, now()) - seg.start_time))), 0)
      INTO v_seg_total
      FROM public.timer_segment seg
     WHERE seg.entry_id = p_entry_id;

    -- 3. Resolve start/end/duration (ported from mig 022).
    IF p_start_time IS NOT NULL AND p_end_time IS NOT NULL THEN
        -- Honor the exact times the user saw/edited in the Save modal.
        v_start_time := p_start_time;
        v_end_time   := p_end_time;
        -- Defensive: never persist an inverted span.
        IF v_end_time <= v_start_time AND p_duration IS NOT NULL THEN
            v_end_time := v_start_time + (p_duration || ' seconds')::interval;
        END IF;
        v_total_duration := extract(epoch from (v_end_time - v_start_time))::integer;
    ELSE
        -- Timer-only path: keep the entry's start, derive duration from override or segments.
        SELECT start_time INTO v_start_time FROM public.time_entry WHERE id = p_entry_id;
        v_total_duration := COALESCE(p_duration, v_seg_total)::integer;
        v_end_time := v_start_time + (v_total_duration || ' seconds')::interval;
    END IF;

    -- 1-59 seconds rounds up to a full minute (matches mig 022).
    IF v_total_duration > 0 AND v_total_duration < 60 THEN
        v_total_duration := 60;
        v_end_time := v_start_time + (v_total_duration || ' seconds')::interval;
    END IF;

    -- 4. Promote to a durable, finalized record.
    UPDATE public.time_entry
       SET start_time  = v_start_time,
           end_time    = v_end_time,
           duration    = v_total_duration::integer,
           comment     = p_comment,
           board_id    = p_board_id,
           item_id     = p_item_id,
           role_id     = p_role_id,
           timer_state = 'finalized',
           updated_at  = now()
     WHERE id = p_entry_id AND user_id = p_user_id
    RETURNING * INTO v_entry;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Timer not found or not owned: %', p_entry_id;
    END IF;

    RETURN v_entry;
END;
$function$;

REVOKE ALL ON FUNCTION public.timer_finalize(uuid, uuid, text, text, text, text, uuid, text, text, text, text, integer, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.timer_finalize(uuid, uuid, text, text, text, text, uuid, text, text, text, text, integer, timestamptz, timestamptz) TO service_role;

-- Policies.
CREATE POLICY "Allow full access to monday_group for service role" ON public.monday_group AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Admin can do everything on monday_webhook" ON public.monday_webhook AS PERMISSIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM user_profiles
  WHERE ((user_profiles.id = auth.uid()) AND (user_profiles.is_admin = true)))));

-- Indexes (small tables first, time_entry / monday_item last).
CREATE INDEX IF NOT EXISTS idx_board_config_board_id ON public.board_config USING btree (board_id);
CREATE INDEX IF NOT EXISTS idx_role_name ON public.role USING btree (name);
CREATE INDEX IF NOT EXISTS idx_user_profiles_monday_user_id ON public.user_profiles USING btree (monday_user_id);
CREATE INDEX IF NOT EXISTS idx_monday_group_board ON public.monday_group USING btree (board_id);
CREATE INDEX IF NOT EXISTS idx_board_role_override_board ON public.board_role_override USING btree (board_id);
CREATE INDEX IF NOT EXISTS idx_column_sync_board ON public.column_sync_config USING btree (board_id);
CREATE INDEX IF NOT EXISTS idx_time_entry_synced_to_monday ON public.time_entry USING btree (synced_to_monday);
CREATE INDEX IF NOT EXISTS idx_time_entry_created_at ON public.time_entry USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_time_entry_user_id ON public.time_entry USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_monday_item_board_id ON public.monday_item USING btree (board_id);
