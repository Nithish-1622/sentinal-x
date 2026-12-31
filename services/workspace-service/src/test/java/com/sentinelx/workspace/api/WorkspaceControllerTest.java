package com.sentinelx.workspace.api;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;

import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class WorkspaceControllerTest {
    @Test
    void listsDemoProject() {
        withController((controller, database) ->
                assertEquals("demo-project", controller.projects().getFirst().get("id")));
    }

    @Test
    void rejectsApprovalWithoutReviewerRole() {
        withController((controller, database) ->
                assertThrows(org.springframework.web.server.ResponseStatusException.class,
                        () -> controller.approve("demo-project", Map.of("role", "engineer"))));
    }

    @Test
    void acceptsApprovalWithReviewerRole() {
        withController((controller, database) -> {
            var approval = controller.approve("demo-project",
                    Map.of("role", "reviewer", "actor", "reviewer-1", "subject_digest", "abc"));
            assertEquals("approved", approval.get("outcome"));
        });
    }

    @Test
    void persistsProjectArtifactsSnapshotsAndApprovalsAcrossControllerInstances() {
        withController((controller, database) -> {
            Map<String, Object> project = controller.createProject(Map.of("name", "Persistence test"));
            String projectId = project.get("id").toString();
            assertNull(project.get("archived_at"));
            controller.registerArtifact(projectId, Map.of("logical_path", "model.json"));
            controller.publishSnapshot(projectId, Map.of("facts", List.of("synthetic")));
            controller.approve(projectId, Map.of("role", "reviewer", "actor", "reviewer-1"));

            var restartedController = new WorkspaceController(new JdbcTemplate(database));
            assertEquals("Persistence test", restartedController.projects().stream()
                    .filter(item -> projectId.equals(item.get("id")))
                    .findFirst().orElseThrow().get("name"));
            assertEquals(1, restartedController.artifacts(projectId).size());
            assertEquals(1, restartedController.snapshots(projectId).size());
            assertEquals(1L, restartedController.overview(projectId).get("artifact_count"));
            assertEquals(1L, new JdbcTemplate(database).queryForObject(
                    "SELECT COUNT(*) FROM approvals WHERE project_id = ?", Long.class, projectId));
        });
    }

    @Test
    void canonicalDigestIsDeterministicAndVersioned() {
        var first = WorkspaceController.sha256Canonical(Map.of("facts", "a", "rules", "r"));
        var second = WorkspaceController.sha256Canonical(Map.of("rules", "r", "facts", "a"));
        assertTrue(first.startsWith("sha256:"));
        assertEquals(first, second);
    }

    private static void withController(ControllerTest test) {
        EmbeddedDatabase database = new EmbeddedDatabaseBuilder()
                .setType(EmbeddedDatabaseType.H2)
                .addScript("schema.sql")
                .build();
        try {
            test.run(new WorkspaceController(new JdbcTemplate(database)), database);
        } finally {
            database.shutdown();
        }
    }

    @FunctionalInterface
    private interface ControllerTest {
        void run(WorkspaceController controller, DataSource database);
    }
}
