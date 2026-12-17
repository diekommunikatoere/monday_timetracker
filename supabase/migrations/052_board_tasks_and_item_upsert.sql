-- 052: task-picker RPC, change-only item upsert RPC, deprecate last_synced_at.
--
-- get_board_tasks: one scan of view_monday_tasks instead of 2 count(exact) queries
-- plus one keyset page per 1000 rows. A scalar jsonb result is not subject to the
-- PostgREST 1000-row cap.
--
-- upsert_monday_items: rewrites a monday_item row only when name / board / parent /
-- group actually changed, so unchanged rows emit no write, no trigger and no
-- Realtime event. Never touches is_active or deleted_at.
--
-- Additive: apply before the app deploy.

SET lock_timeout = '2s';

CREATE OR REPLACE FUNCTION public.get_board_tasks(p_board_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path = public, pg_temp
AS $function$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', v.id, 'name', v.name, 'parent_item_id', v.parent_item_id,
        'parent_item_name', v.parent_item_name, 'group_id', v.group_id,
        'board_id', v.board_id, 'is_active', v.is_active
    ) ORDER BY v.id), '[]'::jsonb)
    FROM public.view_monday_tasks v
    WHERE v.board_id = p_board_id;
$function$;

CREATE OR REPLACE FUNCTION public.upsert_monday_items(p_items jsonb)
 RETURNS integer
 LANGUAGE sql
 SET search_path = public, pg_temp
AS $function$
    WITH input AS (
        SELECT DISTINCT ON (x.id) x.id, x.name, x.board_id, x.parent_item_id, x.group_id
        FROM ROWS FROM (
            jsonb_to_recordset(p_items) AS (id text, name text, board_id text, parent_item_id text, group_id text)
        ) WITH ORDINALITY AS x(id, name, board_id, parent_item_id, group_id, ord)
        ORDER BY x.id, x.ord DESC
    ),
    changed AS (
        INSERT INTO public.monday_item AS mi (id, name, board_id, parent_item_id, group_id, updated_at)
        SELECT i.id, i.name, i.board_id, i.parent_item_id, i.group_id, now()
        FROM input i
        ON CONFLICT (id) DO UPDATE SET
            name = excluded.name,
            board_id = excluded.board_id,
            parent_item_id = excluded.parent_item_id,
            group_id = excluded.group_id,
            updated_at = excluded.updated_at
        WHERE (mi.name, mi.board_id, mi.parent_item_id, mi.group_id)
            IS DISTINCT FROM (excluded.name, excluded.board_id, excluded.parent_item_id, excluded.group_id)
        RETURNING 1
    )
    SELECT count(*)::integer FROM changed;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_board_tasks(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_board_tasks(text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.upsert_monday_items(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_monday_items(jsonb) TO service_role;

COMMENT ON COLUMN public.column_sync_config.last_synced_at IS 'Deprecated: no longer written (2026-12). Use item_sync_log.';
