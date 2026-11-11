-- Parent ↔ student authorization (explicit links only)
CREATE TABLE IF NOT EXISTS parent_student_links (
    id VARCHAR(255) PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    parent_user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_id VARCHAR(255) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    relationship VARCHAR(50) NOT NULL DEFAULT 'guardian'
        CHECK (relationship IN ('father', 'mother', 'guardian', 'other')),
    is_primary BOOLEAN NOT NULL DEFAULT false,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'pending', 'revoked')),
    linked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    linked_by VARCHAR(255) NOT NULL DEFAULT '',
    revoked_at TIMESTAMP,
    revoked_by VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (organization_id, parent_user_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_parent_student_links_parent
    ON parent_student_links (organization_id, parent_user_id, status);

CREATE INDEX IF NOT EXISTS idx_parent_student_links_student
    ON parent_student_links (organization_id, student_id, status);
