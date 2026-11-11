-- Per-student fee ledger (manual or class bulk). Soft-delete via is_active only.

CREATE TABLE IF NOT EXISTS student_fees (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    student_id VARCHAR(255) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    student_name VARCHAR(255) NOT NULL DEFAULT '',
    enrollment_id VARCHAR(255),
    academic_year VARCHAR(50) NOT NULL DEFAULT '',
    term_id VARCHAR(255),
    term_name VARCHAR(255),
    class_id VARCHAR(255),
    class_name VARCHAR(255),
    fee_type VARCHAR(50) NOT NULL DEFAULT 'tuition',
    title VARCHAR(255) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('paid', 'partial', 'unpaid', 'overdue', 'waived')),
    due_date DATE,
    notes TEXT,
    source VARCHAR(30) NOT NULL DEFAULT 'manual'
        CHECK (source IN ('manual', 'class_bulk')),
    source_batch_id VARCHAR(255),
    class_fee_configuration_id VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255)
);

CREATE INDEX IF NOT EXISTS idx_student_fees_org ON student_fees(organization_id);
CREATE INDEX IF NOT EXISTS idx_student_fees_student ON student_fees(student_id);
CREATE INDEX IF NOT EXISTS idx_student_fees_class ON student_fees(class_id);
CREATE INDEX IF NOT EXISTS idx_student_fees_batch ON student_fees(source_batch_id);
CREATE INDEX IF NOT EXISTS idx_student_fees_active ON student_fees(organization_id, student_id, is_active)
    WHERE is_active = true;

COMMENT ON TABLE student_fees IS 'Fee charges per student; deactivate with is_active=false (no hard delete).';
