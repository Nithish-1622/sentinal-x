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
    created_at VARCHAR(40) NOT NULL,
    storage_key VARCHAR(512) NOT NULL,
    byte_size BIGINT NOT NULL
);

ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS storage_key VARCHAR(512);
ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS byte_size BIGINT DEFAULT 0;

CREATE INDEX IF NOT EXISTS artifacts_project_idx ON artifacts(project_id, created_at, id);

CREATE TABLE IF NOT EXISTS snapshots (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id),
    schema_version VARCHAR(40) NOT NULL,
    canonical_digest VARCHAR(80) NOT NULL,
    coverage_flags TEXT NOT NULL,
    snapshot_payload TEXT NOT NULL,
    status VARCHAR(40) NOT NULL,
    published_at VARCHAR(40) NOT NULL
);

ALTER TABLE snapshots ADD COLUMN IF NOT EXISTS snapshot_payload TEXT DEFAULT '{}';

CREATE INDEX IF NOT EXISTS snapshots_project_idx ON snapshots(project_id, published_at, id);

CREATE TABLE IF NOT EXISTS approvals (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id),
    actor VARCHAR(255) NOT NULL,
    subject_kind VARCHAR(80) NOT NULL,
    subject_digest VARCHAR(128) NOT NULL,
    plan_digest VARCHAR(128),
    snapshot_digest VARCHAR(128),
    environment_digest VARCHAR(128),
    outcome VARCHAR(40) NOT NULL,
    created_at VARCHAR(40) NOT NULL
);

ALTER TABLE approvals ADD COLUMN IF NOT EXISTS plan_digest VARCHAR(128);
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS snapshot_digest VARCHAR(128);
ALTER TABLE approvals ADD COLUMN IF NOT EXISTS environment_digest VARCHAR(128);

CREATE TABLE IF NOT EXISTS project_memberships (
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id),
    actor_id VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    granted_at VARCHAR(40) NOT NULL,
    PRIMARY KEY (project_id, actor_id)
);
