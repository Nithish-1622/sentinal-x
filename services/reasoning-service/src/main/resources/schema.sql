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
