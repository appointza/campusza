-- School activity rows belong to an academic year, same as organization_id.
-- People, rooms, subjects, and reference values stay organization-level.

ALTER TABLE attendance
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE homework_assignments
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE school_notices
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE school_calendar_weekly_rules
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE school_calendar_day_overrides
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE staff_leaves
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE staff_schedules
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE staff_replacements
    ADD COLUMN IF NOT EXISTS academic_year VARCHAR(255) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_attendance_org_year ON attendance (organization_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_homework_org_year ON homework_assignments (organization_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_school_notices_org_year ON school_notices (organization_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_staff_leaves_org_year ON staff_leaves (organization_id, academic_year);
