-- 049_time_entry_end_after_start.sql
--
-- A time entry may never end before it starts. timeEntryWrites rejects
-- end <= start (400) on create, update, and finalize; this constraint is the
-- database backstop for every other writer (timer RPCs, webhooks, manual SQL).
--
-- `>=` rather than `>`: timer_park / timer_finalize can store a zero-length run.
-- A NULL end_time is a live (running/paused) timer and is not checked.
--
-- Added NOT VALID so the migration never fails on unknown legacy rows: new
-- inserts and updates are checked right away, existing rows only by the
-- VALIDATE below. If a legacy inverted row exists, VALIDATE fails, the
-- constraint stays NOT VALID (still enforced on writes) and a NOTICE is raised.
-- Note: Postgres also checks a NOT VALID constraint when such a legacy row is
-- updated, so an inverted row must have its times fixed before any other edit.

ALTER TABLE public.time_entry
    ADD CONSTRAINT time_entry_end_not_before_start
    CHECK (end_time IS NULL OR end_time >= start_time) NOT VALID;

DO $$
BEGIN
    ALTER TABLE public.time_entry VALIDATE CONSTRAINT time_entry_end_not_before_start;
EXCEPTION
    WHEN check_violation THEN
        RAISE NOTICE 'time_entry_end_not_before_start left NOT VALID: legacy rows have end_time < start_time';
END;
$$;
