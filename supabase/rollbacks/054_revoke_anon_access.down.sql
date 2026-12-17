-- Rollback for 054, generated 2026-12-17 13:41:04.907341+00 from the live catalog. NOT in migrations/.
-- Revert the app only AFTER this has been applied.
BEGIN;
SET LOCAL lock_timeout = '2s';

-- 1. Recreate the empty monday_column (as of 053).
CREATE TABLE IF NOT EXISTS public.monday_column (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    board_id text NOT NULL,
    monday_column_id text NOT NULL,
    title text NOT NULL,
    type text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE public.monday_column OWNER TO postgres;
COMMENT ON TABLE public.monday_column IS 'Caches Monday.com board column metadata';
ALTER TABLE ONLY public.monday_column ADD CONSTRAINT monday_column_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.monday_column ADD CONSTRAINT monday_column_board_id_monday_column_id_key UNIQUE (board_id, monday_column_id);
ALTER TABLE ONLY public.monday_column ADD CONSTRAINT monday_column_board_id_fkey FOREIGN KEY (board_id) REFERENCES public.monday_board(id) ON DELETE CASCADE;
CREATE INDEX idx_monday_column_board_id ON public.monday_column USING btree (board_id);
CREATE OR REPLACE TRIGGER update_monday_column_updated_at BEFORE UPDATE ON public.monday_column FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER TABLE public.monday_column ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Monday columns are viewable by all" ON public.monday_column FOR SELECT USING (true);
GRANT ALL ON TABLE public.monday_column TO service_role;

-- 2. Table, view and sequence grants for anon / authenticated.
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.app_settings TO anon;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.app_settings TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.board_config TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.board_config TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.board_role_override TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.board_role_override TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.column_sync_config TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.column_sync_config TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.item_sync_log TO anon;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.item_sync_log TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_board TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_board TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_column TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_column TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_group TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_group TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_item TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_item TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_webhook TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.monday_webhook TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.permission_grant TO anon;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.permission_grant TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.role TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.role TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.sync_log TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.sync_log TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.time_entry TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.time_entry TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.time_entry_log TO anon;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.time_entry_log TO authenticated;
GRANT SELECT, UPDATE, USAGE ON SEQUENCE public.time_entry_log_id_seq TO anon;
GRANT SELECT, UPDATE, USAGE ON SEQUENCE public.time_entry_log_id_seq TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.timer_segment TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.timer_segment TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.user_profiles TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.user_profiles TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.view_monday_tasks TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.view_monday_tasks TO authenticated;

-- 3. public-role policies.
CREATE POLICY "Monday boards are viewable by all" ON public.monday_board AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY "Monday items are viewable by all" ON public.monday_item AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY "Roles are viewable by all" ON public.role AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY "Users can view own time entries" ON public.time_entry AS PERMISSIVE FOR SELECT TO public USING (true);

-- 4. Default privileges (postgres, schema public) and the global PUBLIC execute default.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, UPDATE, USAGE ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, UPDATE, USAGE ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
COMMIT;
