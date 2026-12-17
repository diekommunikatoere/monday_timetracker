-- Generates supabase/rollbacks/054_revoke_anon_access.down.sql from the LIVE catalog.
-- Run right before applying 054 (read-only), e.g.
--   supabase db query --remote --read-only -f supabase/pending/054_generate_rollback.sql
-- and write the single `script` value to the rollback file.
WITH
grants AS (
    SELECT c.relname, c.relkind, a.grantee::regrole::text AS grantee,
           string_agg(a.privilege_type, ', ' ORDER BY a.privilege_type) AS privs
    FROM pg_class c, LATERAL aclexplode(c.relacl) a
    WHERE c.relnamespace = 'public'::regnamespace
      AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole)
    GROUP BY 1, 2, 3
),
pols AS (
    SELECT format('CREATE POLICY %I ON public.%I AS %s FOR %s TO %s USING (%s)%s;',
                  policyname, tablename, permissive, cmd,
                  (SELECT string_agg(CASE WHEN r = 'public' THEN 'public' ELSE quote_ident(r) END, ', ') FROM unnest(roles) r),
                  qual, COALESCE(' WITH CHECK (' || with_check || ')', '')) AS stmt,
           tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('role', 'monday_board', 'monday_item', 'time_entry')
      AND policyname IN ('Roles are viewable by all', 'Monday boards are viewable by all', 'Monday items are viewable by all', 'Users can view own time entries')
),
defacl AS (
    SELECT d.defaclobjtype, a.grantee::regrole::text AS grantee,
           string_agg(a.privilege_type, ', ' ORDER BY a.privilege_type) AS privs
    FROM pg_default_acl d, LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclrole = 'postgres'::regrole
      AND d.defaclnamespace = 'public'::regnamespace
      AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole)
    GROUP BY 1, 2
)
SELECT concat_ws(E'\n',
    '-- Rollback for 054, generated ' || now()::text || ' from the live catalog. NOT in migrations/.',
    '-- Revert the app only AFTER this has been applied.',
    'BEGIN;',
    'SET LOCAL lock_timeout = ''2s'';',
    '',
    '-- 1. Recreate the empty monday_column (as of 053).',
    'CREATE TABLE IF NOT EXISTS public.monday_column (',
    '    id uuid DEFAULT gen_random_uuid() NOT NULL,',
    '    board_id text NOT NULL,',
    '    monday_column_id text NOT NULL,',
    '    title text NOT NULL,',
    '    type text NOT NULL,',
    '    updated_at timestamp with time zone DEFAULT now() NOT NULL',
    ');',
    'ALTER TABLE public.monday_column OWNER TO postgres;',
    'COMMENT ON TABLE public.monday_column IS ''Caches Monday.com board column metadata'';',
    'ALTER TABLE ONLY public.monday_column ADD CONSTRAINT monday_column_pkey PRIMARY KEY (id);',
    'ALTER TABLE ONLY public.monday_column ADD CONSTRAINT monday_column_board_id_monday_column_id_key UNIQUE (board_id, monday_column_id);',
    'ALTER TABLE ONLY public.monday_column ADD CONSTRAINT monday_column_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.monday_board(id) ON DELETE CASCADE;',
    'CREATE INDEX idx_monday_column_board_id ON public.monday_column USING btree (board_id);',
    'CREATE OR REPLACE TRIGGER update_monday_column_updated_at BEFORE UPDATE ON public.monday_column FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();',
    'ALTER TABLE public.monday_column ENABLE ROW LEVEL SECURITY;',
    'CREATE POLICY "Monday columns are viewable by all" ON public.monday_column FOR SELECT USING (true);',
    'GRANT ALL ON TABLE public.monday_column TO service_role;',
    '',
    '-- 2. Table, view and sequence grants for anon / authenticated.',
    (SELECT string_agg(format('GRANT %s ON %s public.%I TO %s;', privs, CASE WHEN relkind = 'S' THEN 'SEQUENCE' ELSE 'TABLE' END, relname, grantee), E'\n' ORDER BY relname, grantee) FROM grants),
    '',
    '-- 3. public-role policies.',
    (SELECT string_agg(stmt, E'\n' ORDER BY tablename, policyname) FROM pols),
    '',
    '-- 4. Default privileges (postgres, schema public) and the global PUBLIC execute default.',
    (SELECT string_agg(format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT %s ON %s TO %s;', privs,
                              CASE defaclobjtype WHEN 'r' THEN 'TABLES' WHEN 'S' THEN 'SEQUENCES' WHEN 'f' THEN 'FUNCTIONS' END, grantee), E'\n' ORDER BY defaclobjtype, grantee) FROM defacl),
    'ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT EXECUTE ON FUNCTIONS TO PUBLIC;',
    'COMMIT;'
) AS script;
