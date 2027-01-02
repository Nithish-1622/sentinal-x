package com.sentinelx.workspace.api;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class WorkspaceControllerTest {
    @Test
    void workspaceApiRowsUseContractLowercaseKeys() {
        withController((controller, database) -> {
            var project = controller.projects().getFirst();
            assertTrue(project.containsKey("id"));
            assertFalse(project.containsKey("ID"));

            var snapshot = controller.publishSnapshot("demo-project", Map.of(
                    "facts", List.of(),
                    "coverage_flags", List.of()));
            assertTrue(snapshot.containsKey("id"));
            assertTrue(snapshot.containsKey("project_id"));
            assertTrue(snapshot.containsKey("canonical_digest"));
            assertFalse(snapshot.containsKey("CANONICAL_DIGEST"));
        });
    }

    @Test
    void listsDemoProject() {
        withController((controller, database) ->
                assertEquals("demo-project", controller.projects().getFirst().get("id")));
    }

    @Test
    void refusesApprovalsUntilReviewerIdentityIsAuthenticated() {
        withController((controller, database) -> {
            var error = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.approve("demo-project", Map.of(
                            "subject_kind", "test_plan",
                            "subject_digest", "sha256:" + "a".repeat(64),
                            "outcome", "approved"), null));
            assertEquals(org.springframework.http.HttpStatus.UNAUTHORIZED, error.getStatusCode());
            assertEquals(0L, new JdbcTemplate(database).queryForObject(
                    "SELECT COUNT(*) FROM approvals WHERE project_id = ?", Long.class, "demo-project"));
        });
    }

    @Test
    void requiresTrustedReviewerMembershipBeforeRecordingApproval() {
        withController((controller, database) -> {
            var authentication = new UsernamePasswordAuthenticationToken(
                    "reviewer@example.test",
                    "credentials",
                    List.of(new SimpleGrantedAuthority("ROLE_REVIEWER")));
            var forbidden = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.approve("demo-project", Map.of(
                            "subject_kind", "test_plan",
                            "subject_digest", "sha256:" + "b".repeat(64),
                            "outcome", "approved",
                            "plan_digest", "sha256:" + "c".repeat(64),
                            "snapshot_digest", "sha256:" + "d".repeat(64),
                            "environment_digest", "sha256:" + "e".repeat(64)), authentication));
            assertEquals(org.springframework.http.HttpStatus.FORBIDDEN, forbidden.getStatusCode());

            new JdbcTemplate(database).update("""
                    INSERT INTO project_memberships (project_id, actor_id, role, granted_at)
                    VALUES (?, ?, 'reviewer', ?)
                    """, "demo-project", "reviewer@example.test", "2027-01-02T00:00:00Z");
            var approval = controller.approve("demo-project", Map.of(
                    "subject_kind", "test_plan",
                    "subject_digest", "sha256:" + "b".repeat(64),
                    "outcome", "approved",
                    "plan_digest", "sha256:" + "c".repeat(64),
                    "snapshot_digest", "sha256:" + "d".repeat(64),
                    "environment_digest", "sha256:" + "e".repeat(64)), authentication);

            assertEquals("reviewer@example.test", approval.get("actor"));
            assertEquals("approved", approval.get("outcome"));
            assertEquals("sha256:" + "c".repeat(64), approval.get("plan_digest"));
            assertEquals("sha256:" + "d".repeat(64), approval.get("snapshot_digest"));
            assertEquals("sha256:" + "e".repeat(64), approval.get("environment_digest"));
            assertEquals("sha256:" + "b".repeat(64),
                    controller.approval("demo-project", "sha256:" + "b".repeat(64)).get("subject_digest"));
            assertEquals(1L, new JdbcTemplate(database).queryForObject(
                    "SELECT COUNT(*) FROM approvals WHERE project_id = ?", Long.class, "demo-project"));
        });
    }

    @Test
    void localDemoMembershipGrantIsExplicitAndReviewable() {
        EmbeddedDatabase database = new EmbeddedDatabaseBuilder()
                .generateUniqueName(true)
                .setType(EmbeddedDatabaseType.H2)
                .addScript("classpath:schema.sql")
                .build();
        try {
            var controller = new WorkspaceController(new JdbcTemplate(database), true);
            var membership = controller.grantMembership(
                    "demo-project",
                    Map.of("actor_id", "new-reviewer", "role", "reviewer"),
                    null);
            assertEquals("new-reviewer", membership.get("actor_id"));
            assertEquals("reviewer", membership.get("role"));
            assertEquals(1, controller.memberships("demo-project").stream()
                    .filter(item -> "new-reviewer".equals(item.get("actor_id")))
                    .toList().size());
        } finally {
            database.shutdown();
        }
    }

    @Test
    void localDemoCreatesOnlyExplicitBoundApprovalWithDemoReviewerMembership() {
        EmbeddedDatabase database = new EmbeddedDatabaseBuilder()
                .generateUniqueName(true)
                .setType(EmbeddedDatabaseType.H2)
                .addScript("classpath:schema.sql")
                .build();
        try {
            var controller = new WorkspaceController(new JdbcTemplate(database), true);
            var approval = controller.approve("demo-project", Map.of(
                    "subject_kind", "test_plan",
                    "subject_digest", "sha256:" + "f".repeat(64),
                    "outcome", "approved",
                    "plan_digest", "sha256:" + "1".repeat(64),
                    "snapshot_digest", "sha256:" + "2".repeat(64),
                    "environment_digest", "sha256:" + "3".repeat(64)), null);
            assertEquals("local-demo-reviewer", approval.get("actor"));
            assertEquals("sha256:" + "1".repeat(64), approval.get("plan_digest"));
        } finally {
            database.shutdown();
        }
    }

    @Test
    void rejectsBlankOrOversizedProjectFields() {
        withController((controller, database) -> {
            var missing = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.createProject(Map.of()));
            assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, missing.getStatusCode());

            var blank = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.createProject(Map.of("name", "  ")));
            assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, blank.getStatusCode());

            var oversized = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.createProject(Map.of("name", "p".repeat(256))));
            assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, oversized.getStatusCode());
        });
    }

    @Test
    void archivesProjectsIdempotentlyAndPreservesReadAccess() {
        withController((controller, database) -> {
            String projectId = controller.createProject(Map.of("name", "Archive test"))
                    .get("id").toString();
            var first = controller.archiveProject(projectId);
            var second = controller.archiveProject(projectId);

            assertNotNull(first.get("archived_at"));
            assertEquals(first.get("archived_at"), second.get("archived_at"));
            assertTrue(controller.artifacts(projectId).isEmpty());
            var error = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.registerArtifact(projectId, Map.of()));
            assertEquals(org.springframework.http.HttpStatus.GONE, error.getStatusCode());
        });
    }

    @Test
    void persistsProjectArtifactsAndSnapshotsAcrossControllerInstances() {
        withController((controller, database) -> {
            Map<String, Object> project = controller.createProject(Map.of("name", "Persistence test"));
            String projectId = project.get("id").toString();
            assertNull(project.get("archived_at"));
            String artifactHash = "a".repeat(64);
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.registerArtifact(projectId, Map.of(
                            "logical_path", "model.json",
                            "content_hash", "sha256:" + artifactHash,
                            "storage_key", "projects/" + projectId + "/" + artifactHash,
                            "byte_size", 25.5)));
            controller.registerArtifact(projectId, Map.of(
                    "logical_path", "model.json",
                    "kind", "application/json",
                    "content_hash", "sha256:" + artifactHash,
                    "storage_key", "projects/" + projectId + "/" + artifactHash,
                    "byte_size", 25));
            var publishedSnapshot = controller.publishSnapshot(projectId, Map.of("facts", List.of("synthetic")));
            var restartedController = new WorkspaceController(new JdbcTemplate(database));
            assertEquals("Persistence test", restartedController.projects().stream()
                    .filter(item -> projectId.equals(item.get("id")))
                    .findFirst().orElseThrow().get("name"));
            assertEquals(1, restartedController.artifacts(projectId).size());
            assertEquals(1, restartedController.snapshots(projectId).size());
            assertEquals("{\"facts\":[\"synthetic\"]}",
                    restartedController.snapshots(projectId).getFirst().get("snapshot_payload"));
            assertEquals("{\"facts\":[\"synthetic\"]}",
                    restartedController.snapshot(projectId, publishedSnapshot.get("id").toString())
                            .get("snapshot_payload"));
            assertEquals(1L, restartedController.overview(projectId).get("artifact_count"));
            assertNull(restartedController.overview(projectId).get("finding_count"));
            assertEquals(0L, new JdbcTemplate(database).queryForObject(
                    "SELECT COUNT(*) FROM approvals WHERE project_id = ?", Long.class, projectId));
        });
    }

    @Test
    void canonicalDigestIsDeterministicAndVersioned() {
        var first = WorkspaceController.sha256Canonical(Map.of("facts", "a", "rules", "r"));
        var second = WorkspaceController.sha256Canonical(Map.of("rules", "r", "facts", "a"));
        assertEquals("sha256:8d21afa64516458e640ec6354918188d4e29b023474e14ccd0ed053d9e3f5f52",
                first);
        assertEquals(first, second);
    }

    @Test
    void canonicalDigestSortsNestedObjectKeysAndEscapesJsonStrings() {
        var first = WorkspaceController.sha256Canonical(Map.of(
                "facts", Map.of("b", 2, "a", "line\nbreak")));
        var second = WorkspaceController.sha256Canonical(Map.of(
                "facts", Map.of("a", "line\nbreak", "b", 2)));
        assertEquals(first, second);
    }

    @Test
    void computesSnapshotFactAdditionsAndRemovalsWithoutClaimingTestSelection() {
        withController((controller, database) -> {
            String projectId = controller.createProject(Map.of("name", "Snapshot diff"))
                    .get("id").toString();
            var base = controller.publishSnapshot(projectId, Map.of(
                    "facts", List.of(
                            Map.of("predicate", "component_present", "subject", "TCU"),
                            Map.of("predicate", "communicates_with", "subject", "TCU", "object", "Gateway")),
                    "coverage_flags", List.of()));
            var current = controller.publishSnapshot(projectId, Map.of(
                    "facts", List.of(
                            Map.of("subject", "TCU", "predicate", "component_present"),
                            Map.of("predicate", "trust_zone", "subject", "TCU", "object", "external")),
                    "coverage_flags", List.of()));

            var diff = controller.snapshotDiff(projectId, Map.of(
                    "base_snapshot_id", base.get("id"),
                    "current_snapshot_id", current.get("id")));

            assertEquals(1, diff.get("added_count"));
            assertEquals(1, diff.get("removed_count"));
            assertEquals("not_computed", diff.get("test_selection_status"));
            assertEquals("not_tracked", diff.get("stale_assessment_status"));
            assertEquals(current.get("canonical_digest"), diff.get("current_snapshot_digest"));
            assertEquals("trust_zone", ((Map<?, ?>)((List<?>) diff.get("added_facts")).getFirst())
                    .get("predicate"));
            assertEquals("communicates_with", ((Map<?, ?>)((List<?>) diff.get("removed_facts")).getFirst())
                    .get("predicate"));
        });
    }

    @Test
    void snapshotDiffRequiresDistinctSnapshotsFromTheRequestedProject() {
        withController((controller, database) -> {
            String projectId = controller.createProject(Map.of("name", "Snapshot diff scope"))
                    .get("id").toString();
            String otherProjectId = controller.createProject(Map.of("name", "Other project"))
                    .get("id").toString();
            var base = controller.publishSnapshot(projectId, Map.of("facts", List.of()));
            var other = controller.publishSnapshot(otherProjectId, Map.of("facts", List.of()));

            var identical = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.snapshotDiff(projectId, Map.of(
                            "base_snapshot_id", base.get("id"),
                            "current_snapshot_id", base.get("id"))));
            assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, identical.getStatusCode());

            var crossProject = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.snapshotDiff(projectId, Map.of(
                            "base_snapshot_id", base.get("id"),
                            "current_snapshot_id", other.get("id"))));
            assertEquals(org.springframework.http.HttpStatus.NOT_FOUND, crossProject.getStatusCode());
        });
    }

    @Test
    void rejectsSnapshotDiffWhenStoredSnapshotPayloadDigestDoesNotMatch() {
        withController((controller, database) -> {
            String projectId = controller.createProject(Map.of("name", "Snapshot digest check"))
                    .get("id").toString();
            var base = controller.publishSnapshot(projectId, Map.of("facts", List.of()));
            var current = controller.publishSnapshot(projectId, Map.of(
                    "facts", List.of(Map.of("predicate", "component_present", "subject", "TCU"))));
            new JdbcTemplate(database).update(
                    "UPDATE snapshots SET snapshot_payload = ? WHERE id = ?",
                    "{\"facts\":[]}", current.get("id"));

            var error = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> controller.snapshotDiff(projectId, Map.of(
                            "base_snapshot_id", base.get("id"),
                            "current_snapshot_id", current.get("id"))));
            assertEquals(org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY, error.getStatusCode());
        });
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
