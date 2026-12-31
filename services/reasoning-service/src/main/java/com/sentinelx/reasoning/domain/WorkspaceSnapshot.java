package com.sentinelx.reasoning.domain;

public record WorkspaceSnapshot(
        String id,
        String projectId,
        String canonicalDigest,
        String snapshotPayload) { }
