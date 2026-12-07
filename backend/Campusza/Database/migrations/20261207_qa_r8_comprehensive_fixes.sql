-- QA Round R8 comprehensive fixes migration (idempotent)
-- 2026-12-07: Addresses production readiness issues found in hands-on QA

-- 1. Add indexes for performance (N+1 query fixes)
CREATE INDEX IF NOT EXISTS idx_students_organization_current
    ON students (organization_id, is_current) WHERE is_current = true;

CREATE INDEX IF NOT EXISTS idx_student_enrollments_org_student_current
    ON student_enrollments (organization_id, student_id, is_current) WHERE is_current = true;

CREATE INDEX IF NOT EXISTS idx_exam_series_org_status_dates
    ON exam_series (organization_id, status, start_date, end_date) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_staff_schedules_org_class_day
    ON staff_schedules (organization_id, class_id, day, start_time);

CREATE INDEX IF NOT EXISTS idx_parent_student_links_org_student
    ON parent_student_links (organization_id, student_id) WHERE is_active = true;

-- 2. Add trivial_pin_check for student security
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS has_trivial_pin BOOLEAN DEFAULT false;

COMMENT ON COLUMN users.has_trivial_pin IS 'Tracks if user has a weak/trivial PIN (1234, 0000, etc.) for validation';

-- 3. Ensure room_id can be null (allow "Not set" and room reuse)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'classes'
          AND column_name = 'room_id'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE classes ALTER COLUMN room_id DROP NOT NULL;
    END IF;
END $$;

-- 4. Add cashier display name to organization assets for receipts
ALTER TABLE organization_assets
    ADD COLUMN IF NOT EXISTS cashier_display_name VARCHAR(200);

COMMENT ON COLUMN organization_assets.cashier_display_name IS 'Display name for cashier on receipts (instead of showing email)';
