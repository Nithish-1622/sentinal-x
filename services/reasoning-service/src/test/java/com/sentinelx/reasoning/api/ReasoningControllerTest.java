package com.sentinelx.reasoning.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sentinelx.reasoning.domain.AssuranceAssessmentService;
import com.sentinelx.reasoning.domain.DeterministicAssuranceEngine;
import com.sentinelx.reasoning.domain.ReasoningRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class ReasoningControllerTest {
    private final AssuranceAssessmentService assessmentService = mock(AssuranceAssessmentService.class);
    private final ReasoningRepository repository = mock(ReasoningRepository.class);
    private final ReasoningController controller = new ReasoningController(assessmentService, repository);

    @Test
    void doesNotInventFindingsForUnassessedProjects() {
        when(repository.findings("project-1")).thenReturn(List.of());
        when(repository.obligations("project-1")).thenReturn(List.of());

        assertEquals(List.of(), controller.findings("project-1"));
        assertEquals(List.of(), controller.obligations("project-1"));
    }

    @Test
    void assessmentUsesTheWorkspaceSnapshotSelectedByTheCaller() {
        var result = new DeterministicAssuranceEngine.Result(
                "assessment-1", "project-1", "snapshot-1", digest(), "1.0",
                List.of(), List.of(), List.of(), List.of(), List.of(), List.of(), true);
        when(assessmentService.assess("project-1", "snapshot-1")).thenReturn(result);

        assertEquals(result, controller.assess("project-1",
                new ReasoningController.AssessmentRequest("snapshot-1")));
        verify(assessmentService).assess("project-1", "snapshot-1");
    }

    @Test
    void reportsUnimplementedWhatIfInsteadOfReturningSyntheticPredictions() {
        assertThrows(ResponseStatusException.class, () -> controller.whatIf("project-1", java.util.Map.of()));
    }

    private static String digest() {
        return "sha256:" + "a".repeat(64);
    }
}
