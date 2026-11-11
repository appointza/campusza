-- Rollback: remove one-current enrollment unique index.

DROP INDEX IF EXISTS uq_student_enrollments_one_current_per_org_student;
