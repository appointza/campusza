-- Fee plans, concessions, payments, and receipts. Does not delete existing fee rows.

ALTER TABLE student_fees
    ADD COLUMN IF NOT EXISTS late_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fee_plan_id VARCHAR(255);

CREATE TABLE IF NOT EXISTS fee_plans (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    academic_year VARCHAR(50) NOT NULL DEFAULT '',
    class_id VARCHAR(255) NOT NULL,
    class_name VARCHAR(255) NOT NULL DEFAULT '',
    fee_head VARCHAR(30) NOT NULL CHECK (fee_head IN ('tuition', 'transport', 'admission', 'exam', 'other')),
    title VARCHAR(255) NOT NULL DEFAULT '',
    amount NUMERIC(12, 2) NOT NULL,
    frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'term', 'yearly')),
    late_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS fee_plan_instalments (
    id VARCHAR(255) PRIMARY KEY,
    plan_id VARCHAR(255) NOT NULL REFERENCES fee_plans(id),
    organization_id VARCHAR(255) NOT NULL,
    sequence_no INTEGER NOT NULL,
    due_date DATE NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS fee_concessions (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    student_id VARCHAR(255) NOT NULL,
    plan_id VARCHAR(255),
    kind VARCHAR(30) NOT NULL CHECK (kind IN ('sibling', 'staff_child', 'scholarship', 'other')),
    amount NUMERIC(12, 2) NOT NULL,
    reason VARCHAR(500) NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS fee_receipts (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    receipt_number VARCHAR(40) NOT NULL,
    student_id VARCHAR(255) NOT NULL,
    student_name VARCHAR(255) NOT NULL DEFAULT '',
    class_name VARCHAR(255) NOT NULL DEFAULT '',
    roll_number VARCHAR(40) NOT NULL DEFAULT '',
    parent_name VARCHAR(255) NOT NULL DEFAULT '',
    school_name VARCHAR(255) NOT NULL DEFAULT '',
    amount NUMERIC(12, 2) NOT NULL,
    amount_words VARCHAR(500) NOT NULL DEFAULT '',
    fee_heads VARCHAR(500) NOT NULL DEFAULT '',
    payment_mode VARCHAR(30) NOT NULL,
    payment_reference VARCHAR(120) NOT NULL DEFAULT '',
    paid_on DATE NOT NULL,
    cashier VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'cancelled')),
    cancel_reason VARCHAR(500) NOT NULL DEFAULT '',
    cancelled_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255),
    UNIQUE (organization_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS fee_payments (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    student_fee_id VARCHAR(255) NOT NULL,
    receipt_id VARCHAR(255) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    payment_mode VARCHAR(30) NOT NULL,
    payment_reference VARCHAR(120) NOT NULL DEFAULT '',
    paid_on DATE NOT NULL,
    cashier VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS fee_receipt_series (
    organization_id VARCHAR(255) PRIMARY KEY,
    next_number INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS school_outbound_messages (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    channel VARCHAR(30) NOT NULL,
    audience VARCHAR(255) NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'not_sent',
    reason VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fee_plans_org_class ON fee_plans(organization_id, class_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_fee_payments_day ON fee_payments(organization_id, paid_on);
CREATE INDEX IF NOT EXISTS idx_student_fees_due ON student_fees(organization_id, due_date) WHERE is_active = true;
