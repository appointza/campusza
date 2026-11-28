-- Indexes and attendance totals so large colleges can page lists and read a saved count.

CREATE INDEX IF NOT EXISTS idx_students_org_active
    ON students (organization_id, is_active);

CREATE INDEX IF NOT EXISTS idx_attendance_org_student
    ON attendance (organization_id, student_id)
    WHERE isactive = true;

CREATE INDEX IF NOT EXISTS idx_attendance_org_class_date
    ON attendance (organization_id, class_id, date);

CREATE INDEX IF NOT EXISTS idx_enrollments_org_current
    ON student_enrollments (organization_id, is_current, academic_year)
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_enrollments_org_class
    ON student_enrollments (organization_id, class_id)
    WHERE is_active = true;

CREATE TABLE IF NOT EXISTS student_attendance_totals (
    organization_id VARCHAR(255) NOT NULL,
    student_id VARCHAR(255) NOT NULL,
    marked_count INTEGER NOT NULL DEFAULT 0,
    present_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (organization_id, student_id)
);

INSERT INTO student_attendance_totals (organization_id, student_id, marked_count, present_count, updated_at)
SELECT organization_id, student_id,
       COUNT(*),
       COUNT(*) FILTER (WHERE LOWER(COALESCE(status, '')) IN ('present', 'late')),
       CURRENT_TIMESTAMP
FROM attendance
WHERE isactive = true AND COALESCE(student_id, '') <> ''
GROUP BY organization_id, student_id
ON CONFLICT (organization_id, student_id) DO UPDATE
SET marked_count = EXCLUDED.marked_count,
    present_count = EXCLUDED.present_count,
    updated_at = EXCLUDED.updated_at;
