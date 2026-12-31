package com.sentinelx.workspace.api;

import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class WorkspaceControllerTest {
    @Test
    void listsDemoProject() {
        var controller = new WorkspaceController();
        assertEquals("demo-project", controller.projects().getFirst().get("id"));
    }

    @Test
    void rejectsApprovalWithoutReviewerRole() {
        var controller = new WorkspaceController();
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> controller.approve("demo-project", Map.of("role", "engineer")));
    }

    @Test
    void acceptsApprovalWithReviewerRole() {
        var controller = new WorkspaceController();
        var approval = controller.approve("demo-project",
                Map.of("role", "reviewer", "actor", "reviewer-1", "subject_digest", "abc"));
        assertEquals("approved", approval.get("outcome"));
    }

    @Test
    void canonicalDigestIsDeterministicAndVersioned() {
        var first = WorkspaceController.sha256Canonical(Map.of("facts", "a", "rules", "r"));
        var second = WorkspaceController.sha256Canonical(Map.of("rules", "r", "facts", "a"));
        assertTrue(first.startsWith("sha256:"));
        assertEquals(first, second);
    }
}
