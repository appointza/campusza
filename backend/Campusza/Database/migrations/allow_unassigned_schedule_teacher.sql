-- Allow timetable periods without a teacher assigned yet.
ALTER TABLE staff_schedules
    ALTER COLUMN staff_id DROP NOT NULL;
