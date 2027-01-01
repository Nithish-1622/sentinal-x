package com.sentinelx.reasoning.domain;

public final class SnapshotServiceException extends RuntimeException {
    public SnapshotServiceException(String message) {
        super(message);
    }

    public SnapshotServiceException(String message, Throwable cause) {
        super(message, cause);
    }
}
