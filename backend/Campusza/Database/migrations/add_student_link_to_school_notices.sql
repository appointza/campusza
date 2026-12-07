-- Add student targeting and class context to school notices for fee reminders

ALTER TABLE school_notices
    ADD COLUMN IF NOT EXISTS student_id VARCHAR(255);

ALTER TABLE school_notices
    ADD COLUMN IF NOT EXISTS class_id VARCHAR(255);

ALTER TABLE school_notices
    ADD COLUMN IF NOT EXISTS class_name VARCHAR(255) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_school_notices_student
    ON school_notices (organization_id, student_id, is_active)
    WHERE student_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_school_notices_class
    ON school_notices (organization_id, class_id, is_active)
    WHERE class_id IS NOT NULL;

COMMENT ON COLUMN school_notices.student_id IS 'Optional: when set, notice is targeted to this student and their linked guardians';
COMMENT ON COLUMN school_notices.class_id IS 'Optional: class context for filtering';
COMMENT ON COLUMN school_notices.class_name IS 'Optional: class name for display';
