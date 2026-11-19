-- College academic foundation. School tables stay as they are.
-- PostgreSQL. Ids are text, same as the rest of Campusza.
-- A running section is still a row in classes (nullable college columns below).

CREATE TABLE IF NOT EXISTS college_courses (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    course_code VARCHAR(30) NOT NULL,
    course_name VARCHAR(150) NOT NULL,
    duration_years INT NOT NULL,
    total_semesters INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL DEFAULT '',
    updated_by VARCHAR(255) NOT NULL DEFAULT '',
    CONSTRAINT ck_college_courses_duration CHECK (duration_years BETWEEN 1 AND 6),
    CONSTRAINT ck_college_courses_semesters CHECK (total_semesters = duration_years * 2)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_college_courses_org_code
    ON college_courses (organization_id, course_code)
    WHERE is_active = true;

CREATE TABLE IF NOT EXISTS course_versions (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    course_id VARCHAR(255) NOT NULL REFERENCES college_courses(id),
    version_name VARCHAR(100) NOT NULL,
    effective_from_year INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS course_semesters (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    course_version_id VARCHAR(255) NOT NULL REFERENCES course_versions(id),
    semester_no INT NOT NULL,
    year_no INT NOT NULL,
    semester_name VARCHAR(50) NOT NULL DEFAULT '',
    CONSTRAINT uq_course_semesters_version_no UNIQUE (course_version_id, semester_no)
);

CREATE TABLE IF NOT EXISTS course_subjects (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    course_semester_id VARCHAR(255) NOT NULL REFERENCES course_semesters(id),
    subject_code VARCHAR(30) NOT NULL,
    subject_name VARCHAR(150) NOT NULL,
    credits NUMERIC(5,2),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_course_subjects_code UNIQUE (course_semester_id, subject_code)
);

CREATE TABLE IF NOT EXISTS admission_batches (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    course_id VARCHAR(255) NOT NULL REFERENCES college_courses(id),
    course_version_id VARCHAR(255) NOT NULL REFERENCES course_versions(id),
    batch_name VARCHAR(100) NOT NULL,
    admission_academic_year_id VARCHAR(255) NOT NULL DEFAULT '',
    expected_completion_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL DEFAULT '',
    updated_by VARCHAR(255) NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_admission_batches_name
    ON admission_batches (organization_id, course_id, batch_name)
    WHERE is_active = true;

CREATE TABLE IF NOT EXISTS batch_semester_progress (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    admission_batch_id VARCHAR(255) NOT NULL REFERENCES admission_batches(id),
    course_semester_id VARCHAR(255) NOT NULL REFERENCES course_semesters(id),
    academic_term_id VARCHAR(255),
    start_date DATE,
    end_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'planned',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_batch_progress_semester UNIQUE (admission_batch_id, course_semester_id),
    CONSTRAINT ck_batch_progress_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    CONSTRAINT ck_batch_progress_status CHECK (status IN ('planned', 'active', 'completed'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_batch_progress_one_active
    ON batch_semester_progress (admission_batch_id)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS ix_batch_progress_org_term
    ON batch_semester_progress (organization_id, academic_term_id);

CREATE TABLE IF NOT EXISTS student_course_enrollments (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    student_id VARCHAR(255) NOT NULL,
    admission_batch_id VARCHAR(255) NOT NULL REFERENCES admission_batches(id),
    admission_date DATE NOT NULL,
    enrollment_status VARCHAR(20) NOT NULL DEFAULT 'active',
    actual_completion_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL DEFAULT '',
    updated_by VARCHAR(255) NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_course_one_active
    ON student_course_enrollments (organization_id, student_id)
    WHERE is_active = true AND enrollment_status = 'active';

CREATE INDEX IF NOT EXISTS ix_student_course_batch
    ON student_course_enrollments (organization_id, admission_batch_id);

CREATE TABLE IF NOT EXISTS college_teaching_assignments (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    staff_id VARCHAR(255) NOT NULL,
    course_subject_id VARCHAR(255) NOT NULL REFERENCES course_subjects(id),
    class_id VARCHAR(255) NOT NULL,
    academic_term_id VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL DEFAULT '',
    updated_by VARCHAR(255) NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS ix_college_teaching_staff
    ON college_teaching_assignments (organization_id, staff_id)
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS ix_college_teaching_class
    ON college_teaching_assignments (organization_id, class_id)
    WHERE is_active = true;

ALTER TABLE classes ADD COLUMN IF NOT EXISTS course_id VARCHAR(255);
ALTER TABLE classes ADD COLUMN IF NOT EXISTS admission_batch_id VARCHAR(255);
ALTER TABLE classes ADD COLUMN IF NOT EXISTS course_semester_id VARCHAR(255);
ALTER TABLE classes ADD COLUMN IF NOT EXISTS batch_semester_progress_id VARCHAR(255);

CREATE INDEX IF NOT EXISTS ix_classes_batch_progress
    ON classes (organization_id, batch_semester_progress_id)
    WHERE batch_semester_progress_id IS NOT NULL AND batch_semester_progress_id <> '';
