-- Scope bell schedule rows per organization, academic year, and term.

ALTER TABLE grade_periods
    ADD COLUMN IF NOT EXISTS academic_year_id VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS academic_year_name VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS term_id VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS term_name VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE grade_periods DROP CONSTRAINT IF EXISTS grade_periods_organization_id_grade_id_period_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_periods_org_year_term_grade_code
    ON grade_periods (organization_id, academic_year_id, term_id, grade_id, period_code);

CREATE INDEX IF NOT EXISTS idx_grade_periods_org_year_term_grade
    ON grade_periods (organization_id, academic_year_id, term_id, grade_id)
    WHERE is_active = true;
