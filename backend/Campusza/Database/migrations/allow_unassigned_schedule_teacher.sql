-- Allow timetable periods without a teacher assigned yet (idempotent).
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'staff_schedules'
          AND column_name = 'staff_id'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE staff_schedules ALTER COLUMN staff_id DROP NOT NULL;
    END IF;
END $$;
