package com.sentinelx.reasoning.domain;

public final class SnapshotNotFoundException extends RuntimeException {
    public SnapshotNotFoundException() {
        super("Unknown project snapshot");
    }
}
