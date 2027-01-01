package com.sentinelx.reasoning.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sentinelx.reasoning.domain.AssuranceAssessmentService;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.ChangeImpactResult;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.ConservativeTestPlan;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.AuthorizationOverride;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.WhatIfResult;
import com.sentinelx.reasoning.domain.DeterministicAssuranceEngine;
import com.sentinelx.reasoning.domain.ReasoningRepository;
import com.sentinelx.reasoning.domain.ReasoningRepository.AssessmentFreshness;
import java.util.List;
import org.junit.jupiter.api.Test;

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
    void assessmentFreshnessIsProjectScoped() {
        var freshness = List.of(new AssessmentFreshness(
                "assessment-1", "snapshot-1", digest(), "stale",
                "snapshot-2", digest(), "2027-01-01T00:00:00Z"));
        when(repository.assessmentFreshness("project-1")).thenReturn(freshness);

        assertEquals(freshness, controller.assessmentFreshness("project-1"));
        verify(repository).assessmentFreshness("project-1");
    }

    @Test
    void forwardsBoundedWhatIfAssumptionsToTheAssessmentService() {
        var expected = new WhatIfResult(
                "project-1", "snapshot-1", digest(), true,
                List.of("authorization_enforced for DiagnosticECU is SATISFIED"),
                List.of(), List.of(), List.of("Counterfactual only"));
        when(assessmentService.whatIf(
                "project-1", "snapshot-1", List.of(new AuthorizationOverride("DiagnosticECU", "SATISFIED"))))
                .thenReturn(expected);

        assertEquals(expected, controller.whatIf("project-1",
                new ReasoningController.WhatIfRequest(
                        "snapshot-1",
                        List.of(new ReasoningController.AuthorizationAssumption("DiagnosticECU", "SATISFIED")))));
        verify(assessmentService).whatIf(
                "project-1", "snapshot-1", List.of(new AuthorizationOverride("DiagnosticECU", "SATISFIED")));
    }

    @Test
    void changeImpactRouteDelegatesBothSnapshotIds() {
        var staleAssessment = new AssessmentFreshness(
                "assessment-1", "snapshot-base", digest(), "stale",
                "snapshot-current", digest(), "2027-01-01T00:00:00Z");
        var result = new ChangeImpactResult(
                "project-1", "snapshot-base", digest(), "snapshot-current", digest(),
                List.of(), List.of(), List.of(), List.of(), List.of(), List.of(), "stale", List.of(staleAssessment),
                new ConservativeTestPlan(
                        "planned_not_run", true, List.of("unauthorized_protected_operation"),
                        List.of(), "Dependency coverage is not available."));
        when(assessmentService.changeImpact("project-1", "snapshot-base", "snapshot-current"))
                .thenReturn(result);

        assertEquals(result, controller.changeImpact("project-1",
                new ReasoningController.ChangeImpactRequest("snapshot-base", "snapshot-current")));
        verify(assessmentService).changeImpact("project-1", "snapshot-base", "snapshot-current");
    }

    private static String digest() {
        return "sha256:" + "a".repeat(64);
    }
}
