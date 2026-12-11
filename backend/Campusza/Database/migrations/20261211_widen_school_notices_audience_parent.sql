-- Allow guardian-only notices (audience = 'parent'), used by fee reminders and guardian notices.
-- Idempotent: safe to run more than once. The app keeps working before this runs
-- (fee reminders fall back to student-targeted notices).

DO $$
DECLARE
    con RECORD;
BEGIN
    IF to_regclass('public.school_notices') IS NULL THEN
        RAISE NOTICE 'school_notices does not exist; skipping';
        RETURN;
    END IF;

    -- Drop any audience CHECK that does not already allow 'parent' (normally school_notices_audience_check).
    FOR con IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'school_notices'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%audience%'
          AND pg_get_constraintdef(c.oid) NOT ILIKE '%''parent''%'
    LOOP
        EXECUTE format('ALTER TABLE school_notices DROP CONSTRAINT %I', con.conname);
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'school_notices'
          AND c.conname = 'school_notices_audience_check'
    ) THEN
        ALTER TABLE school_notices
            ADD CONSTRAINT school_notices_audience_check
            CHECK (audience IN ('all', 'staff', 'student', 'parent'));
    END IF;
END $$;
