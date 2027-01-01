package com.sentinelx.reasoning.domain;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

@Component
public final class WorkspaceSnapshotClient implements SnapshotProvider {
    private final RestClient restClient;

    public WorkspaceSnapshotClient(
            RestClient.Builder builder,
            @Value("${sentinelx.workspace-service.url}") String workspaceServiceUrl) {
        var requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(java.time.Duration.ofSeconds(2));
        requestFactory.setReadTimeout(java.time.Duration.ofSeconds(5));
        this.restClient = builder
                .baseUrl(workspaceServiceUrl)
                .requestFactory(requestFactory)
                .build();
    }

    @Override
    public WorkspaceSnapshot fetch(String projectId, String snapshotId) {
        try {
            var response = restClient.get()
                    .uri("/api/v1/projects/{projectId}/snapshots/{snapshotId}", projectId, snapshotId)
                    .retrieve()
                    .body(WorkspaceSnapshotResponse.class);
            if (response == null) {
                throw new SnapshotServiceException("Workspace returned an empty snapshot response");
            }
            return new WorkspaceSnapshot(
                    response.id(), response.projectId(), response.canonicalDigest(), response.snapshotPayload());
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().equals(HttpStatusCode.valueOf(404))) {
                throw new SnapshotNotFoundException();
            }
            throw new SnapshotServiceException("Workspace rejected the snapshot request", exception);
        } catch (ResourceAccessException exception) {
            throw new SnapshotServiceException("Workspace snapshot service is unavailable", exception);
        }
    }

    private record WorkspaceSnapshotResponse(
            String id,
            String projectId,
            String canonicalDigest,
            String snapshotPayload) { }
}
