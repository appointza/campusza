-- Launch performance indexes (dashboards, fee pages, timetables, exams, guardian views).
-- Idempotent: every index uses IF NOT EXISTS, and each statement is isolated so a table or column
-- missing on an older database only raises a NOTICE instead of aborting the script.
-- Builds on add_scale_indexes.sql, 20261207_qa_r8_comprehensive_fixes.sql and the index ideas in PR #5.
-- The app works the same before and after this runs; it only makes queries faster.
-- Tip: on a busy production database you can run each CREATE INDEX with CONCURRENTLY by hand instead.

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_student_fees_org_student ON student_fees (organization_id, student_id) WHERE is_active = true;
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_student_fees_org_student: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_student_fees_org_due ON student_fees (organization_id, due_date) WHERE is_active = true AND status NOT IN ('paid', 'waived');
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_student_fees_org_due: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_fee_receipts_org_student_paid ON fee_receipts (organization_id, student_id, paid_on DESC);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_fee_receipts_org_student_paid: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_fee_payments_org_receipt ON fee_payments (organization_id, receipt_id);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_fee_payments_org_receipt: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_attendance_org_student_date ON attendance (organization_id, student_id, date);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_attendance_org_student_date: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_attendance_org_class_date_v2 ON attendance (organization_id, class_id, date);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_attendance_org_class_date_v2: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_homework_org_class_due ON homework_assignments (organization_id, class_id, due_date);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_homework_org_class_due: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_staff_schedules_org_staff_day ON staff_schedules (organization_id, staff_id, day);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_staff_schedules_org_staff_day: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_staff_schedules_org_class_day_v2 ON staff_schedules (organization_id, class_id, day);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_staff_schedules_org_class_day_v2: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_staff_leaves_org_staff_dates ON staff_leaves (organization_id, staff_id, start_date, end_date);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_staff_leaves_org_staff_dates: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_staff_replacements_org_date ON staff_replacements (organization_id, date);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_staff_replacements_org_date: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_exam_sessions_org_series_date ON exam_sessions (organization_id, exam_series_id, exam_date);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_exam_sessions_org_series_date: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_exam_marks_org_enrollment ON exam_marks (organization_id, student_enrollment_id);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_exam_marks_org_enrollment: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_student_enrollments_org_student ON student_enrollments (organization_id, student_id) WHERE is_active = true;
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_student_enrollments_org_student: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_parent_student_links_org_student_v2 ON parent_student_links (organization_id, student_id);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_parent_student_links_org_student_v2: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_school_notices_org_audience ON school_notices (organization_id, audience, is_active);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_school_notices_org_audience: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email));
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_users_lower_email: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_users_mobile ON users (mobile);
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_users_mobile: %', SQLERRM;
END $$;

DO $$ BEGIN
    CREATE INDEX IF NOT EXISTS idx_staff_org_lower_email ON staff (organization_id, LOWER(email));
EXCEPTION WHEN undefined_table OR undefined_column OR invalid_parameter_value THEN
    RAISE NOTICE 'skipped idx_staff_org_lower_email: %', SQLERRM;
END $$;

