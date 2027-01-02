CREATE TABLE IF NOT EXISTS assessments (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(128) NOT NULL,
    snapshot_id VARCHAR(128) NOT NULL,
    snapshot_digest VARCHAR(80) NOT NULL,
    rule_set_version VARCHAR(32) NOT NULL,
    result_json TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assessments_project_created
    ON assessments (project_id, created_at, id);

CREATE TABLE IF NOT EXISTS snapshot_change_events (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(128) NOT NULL,
    base_snapshot_id VARCHAR(128) NOT NULL,
    base_snapshot_digest VARCHAR(80) NOT NULL,
    current_snapshot_id VARCHAR(128) NOT NULL,
    current_snapshot_digest VARCHAR(80) NOT NULL,
    added_fact_count INTEGER NOT NULL,
    removed_fact_count INTEGER NOT NULL,
    detected_at VARCHAR(40) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshot_changes_project_base
    ON snapshot_change_events (project_id, base_snapshot_id, detected_at, id);

CREATE TABLE IF NOT EXISTS reasoning_findings (
    id VARCHAR(128) NOT NULL,
    assessment_id VARCHAR(36) NOT NULL,
    project_id VARCHAR(128) NOT NULL,
    snapshot_id VARCHAR(128) NOT NULL,
    payload_json TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    PRIMARY KEY (assessment_id, id),
    FOREIGN KEY (assessment_id) REFERENCES assessments (id)
);

CREATE INDEX IF NOT EXISTS idx_reasoning_findings_project_created
    ON reasoning_findings (project_id, created_at, id);

CREATE TABLE IF NOT EXISTS reasoning_obligations (
    id VARCHAR(128) NOT NULL,
    assessment_id VARCHAR(36) NOT NULL,
    project_id VARCHAR(128) NOT NULL,
    snapshot_id VARCHAR(128) NOT NULL,
    payload_json TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    PRIMARY KEY (assessment_id, id),
    FOREIGN KEY (assessment_id) REFERENCES assessments (id)
);

CREATE INDEX IF NOT EXISTS idx_reasoning_obligations_project_created
    ON reasoning_obligations (project_id, created_at, id);

CREATE TABLE IF NOT EXISTS attack_paths (
    id VARCHAR(128) NOT NULL,
    assessment_id VARCHAR(36) NOT NULL,
    project_id VARCHAR(128) NOT NULL,
    snapshot_id VARCHAR(128) NOT NULL,
    payload_json TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    PRIMARY KEY (assessment_id, id),
    FOREIGN KEY (assessment_id) REFERENCES assessments (id)
);

CREATE INDEX IF NOT EXISTS idx_attack_paths_project_created
    ON attack_paths (project_id, created_at, id);

CREATE TABLE IF NOT EXISTS finding_reviews (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(128) NOT NULL,
    finding_id VARCHAR(128) NOT NULL,
    disposition VARCHAR(40) NOT NULL,
    risk_state VARCHAR(40) NOT NULL,
    assignee VARCHAR(255),
    justification TEXT NOT NULL,
    reviewer_identity VARCHAR(255) NOT NULL,
    created_at VARCHAR(40) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finding_reviews_project_finding
    ON finding_reviews (project_id, finding_id, created_at, id);
