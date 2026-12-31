CREATE TABLE IF NOT EXISTS projects (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    domain VARCHAR(100) NOT NULL,
    scope VARCHAR(2000) NOT NULL,
    project_role VARCHAR(50) NOT NULL,
    archived_at VARCHAR(40),
    created_at VARCHAR(40) NOT NULL
);

CREATE TABLE IF NOT EXISTS artifacts (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id),
    logical_path VARCHAR(2000) NOT NULL,
    kind VARCHAR(255) NOT NULL,
    content_hash VARCHAR(128) NOT NULL,
    status VARCHAR(40) NOT NULL,
    created_at VARCHAR(40) NOT NULL
);

CREATE INDEX IF NOT EXISTS artifacts_project_idx ON artifacts(project_id, created_at, id);

CREATE TABLE IF NOT EXISTS snapshots (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id),
    schema_version VARCHAR(40) NOT NULL,
    canonical_digest VARCHAR(80) NOT NULL,
    coverage_flags TEXT NOT NULL,
    status VARCHAR(40) NOT NULL,
    published_at VARCHAR(40) NOT NULL
);

CREATE INDEX IF NOT EXISTS snapshots_project_idx ON snapshots(project_id, published_at, id);

CREATE TABLE IF NOT EXISTS approvals (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id),
    actor VARCHAR(255) NOT NULL,
    subject_kind VARCHAR(80) NOT NULL,
    subject_digest VARCHAR(128) NOT NULL,
    outcome VARCHAR(40) NOT NULL,
    created_at VARCHAR(40) NOT NULL
);
