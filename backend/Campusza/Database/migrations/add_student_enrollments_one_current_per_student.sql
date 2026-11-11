-- Enforce at most one current enrollment per student within an organization.
-- Prerequisite: no duplicate rows where is_current = true for the same (organization_id, student_id).
-- Run on development/staging before production after verifying with duplicate diagnostic query.

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_enrollments_one_current_per_org_student
    ON student_enrollments (organization_id, student_id)
    WHERE is_current = true;

COMMENT ON INDEX uq_student_enrollments_one_current_per_org_student IS
    'At most one active current enrollment per student per organization (is_current = true).';
