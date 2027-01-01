package com.sentinelx.reasoning.domain;

public interface SnapshotProvider {
    WorkspaceSnapshot fetch(String projectId, String snapshotId);
}
