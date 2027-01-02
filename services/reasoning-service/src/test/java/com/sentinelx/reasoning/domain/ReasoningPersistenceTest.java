package com.sentinelx.reasoning.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.BDDMockito.given;

import com.sentinelx.reasoning.ReasoningApplication;
import com.sentinelx.reasoning.api.KnowledgeController;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.AuthorizationOverride;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(
        classes = ReasoningApplication.class,
        properties = "spring.datasource.url=jdbc:h2:mem:reasoning-test;DB_CLOSE_DELAY=-1")
class ReasoningPersistenceTest {
    private static final String SNAPSHOT_PAYLOAD = """
            {"facts":[
              {"predicate":"component_present","subject":"TCU","object":"ecu","locator":"$.components[0]","evidence_level":"E3","assertion_kind":"static"},
              {"predicate":"component_present","subject":"DiagnosticECU","object":"ecu","locator":"$.components[1]","evidence_level":"E3","assertion_kind":"static"},
              {"predicate":"trust_zone","subject":"TCU","object":"external_connected","locator":"$.components[0].trust_zone","evidence_level":"E3","assertion_kind":"static"},
              {"predicate":"trust_zone","subject":"DiagnosticECU","object":"diagnostic","locator":"$.components[1].trust_zone","evidence_level":"E3","assertion_kind":"static"},
              {"predicate":"communicates_with","subject":"TCU","object":"DiagnosticECU","locator":"$.connections[0]","evidence_level":"E3","assertion_kind":"static"}
            ]}
            """;

    @Autowired
    private AssuranceAssessmentService assessmentService;
    @Autowired
    private ReasoningRepository repository;
    @Autowired
    private KnowledgeCatalog knowledgeCatalog;
    @Autowired
    private KnowledgeController knowledgeController;
    @Autowired
    private JdbcTemplate jdbc;
    @MockitoBean
    private SnapshotProvider snapshotProvider;

    @BeforeEach
    void clearPersistedResults() {
        jdbc.update("DELETE FROM snapshot_change_events");
        jdbc.update("DELETE FROM finding_reviews");
        jdbc.update("DELETE FROM reasoning_findings");
        jdbc.update("DELETE FROM reasoning_obligations");
        jdbc.update("DELETE FROM attack_paths");
        jdbc.update("DELETE FROM assessments");
    }

    @Test
    void findingReviewsAreAppendOnlyAndExposeLatestAndHistory() {
        var first = repository.reviewFinding(
                "project-1", "F-001", "under_investigation", "unknown",
                "security-engineer", "Static evidence is incomplete", "reviewer-1");
        var second = repository.reviewFinding(
                "project-1", "F-001", "affected", "high",
                "security-engineer", "Dynamic authorization evidence is now available", "reviewer-2");

        assertEquals("affected", second.disposition());
        assertEquals("high", second.riskState());
        assertEquals("reviewer-2", second.reviewerIdentity());
        assertEquals(second, repository.latestFindingReview("project-1", "F-001").orElseThrow());
        assertEquals(List.of(first, second), repository.findingReviews("project-1", "F-001"));
    }

    @Test
    void persistsAssessmentsFindingsAndPathsAgainstTheirPublishedSnapshot() {
        given(snapshotProvider.fetch("project-1", "snapshot-1"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-1", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));

        var result = assessmentService.assess("project-1", "snapshot-1");
        var repeatedResult = assessmentService.assess("project-1", "snapshot-1");

        var storedAssessments = repository.assessments("project-1");
        assertEquals(2, storedAssessments.size());
        assertTrue(storedAssessments.stream().anyMatch(item -> item.id().equals(result.id())));
        assertTrue(storedAssessments.stream().anyMatch(item -> item.id().equals(repeatedResult.id())));
        assertEquals(result.findings().getFirst().id(), repeatedResult.findings().getFirst().id());
        assertEquals(2, repository.obligations("project-1").size());
        assertEquals(2, repository.findings("project-1").size());
        assertEquals(2, repository.paths("project-1").size());
        assertEquals("snapshot-1", result.snapshotId());
        assertEquals(List.of("SX-KNOWLEDGE-DIAG-AUTH-001"),
                result.findings().getFirst().knowledgeEntryIds());
        var evidence = repository.paths("project-1").getFirst().path("evidence");
        assertEquals(5, evidence.size());
        assertEquals("$.connections[0]", evidence.get(4).asText());
    }

    @Test
    void rejectsPersistedSnapshotPayloadWhenItsDigestDoesNotMatch() {
        given(snapshotProvider.fetch("project-1", "snapshot-1"))
                .willReturn(new WorkspaceSnapshot("snapshot-1", "project-1", digest("{}"), SNAPSHOT_PAYLOAD));

        var exception = assertThrows(ResponseStatusException.class,
                () -> assessmentService.assess("project-1", "snapshot-1"));

        assertEquals(502, exception.getStatusCode().value());
        assertTrue(repository.assessments("project-1").isEmpty());
    }

    @Test
    void offlineKnowledgePackIsVersionedAttributedAndExplicitAboutCoverage() {
        var pack = knowledgeCatalog.pack("sentinelx.automotive-diagnostics");

        assertEquals("1.0.0", pack.version());
        assertEquals(List.of(pack), knowledgeController.packs());
        assertEquals(pack, knowledgeController.pack(pack.packId()));
        var unknownPack = assertThrows(ResponseStatusException.class,
                () -> knowledgeController.pack("missing"));
        assertEquals(404, unknownPack.getStatusCode().value());
        assertTrue(pack.coverage().contains("not a complete taxonomy"));
        assertTrue(pack.sources().stream().allMatch(source ->
                source.uri().startsWith("https://") && source.termsUri().startsWith("https://")
                        && !source.licenseNote().isBlank()));
        assertTrue(pack.entries().stream().anyMatch(entry ->
                entry.ruleIds().contains("AUTO-DIAG-001")
                        && entry.taxonomyRefs().contains("EMB3D-PID-4111")
                        && entry.taxonomyRefs().contains("CWE-306")
                        && entry.mitigationRefs().contains("EMB3D-MID-018")));
    }

    @Test
    void counterfactualPredictionDoesNotPersistOrPromoteSnapshotEvidence() {
        given(snapshotProvider.fetch("project-1", "snapshot-1"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-1", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));
        var baseline = assessmentService.assess("project-1", "snapshot-1");

        var prediction = assessmentService.whatIf(
                "project-1", "snapshot-1",
                List.of(new AuthorizationOverride("DiagnosticECU", "SATISFIED")));

        assertTrue(prediction.counterfactualOnly());
        assertEquals("conditional", prediction.before().getFirst().status());
        assertEquals("blocked", prediction.after().getFirst().status());
        assertTrue(prediction.limitations().stream().anyMatch(value -> value.contains("No revised artifact")));
        assertEquals(1, repository.assessments("project-1").size());
        assertEquals(1, repository.paths("project-1").size());
        assertEquals(baseline.paths().getFirst().status(),
                repository.assessment("project-1", baseline.id()).orElseThrow().paths().getFirst().status());
    }

    @Test
    void rejectsAuthorizationAssumptionsOutsideDiagnosticComponents() {
        given(snapshotProvider.fetch("project-1", "snapshot-1"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-1", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));

        var exception = assertThrows(ResponseStatusException.class,
                () -> assessmentService.whatIf(
                        "project-1", "snapshot-1", List.of(new AuthorizationOverride("TCU", "SATISFIED"))));

        assertEquals(422, exception.getStatusCode().value());
        assertTrue(repository.assessments("project-1").isEmpty());
    }

    @Test
    void changeImpactComparesFactsAndUsesUnexecutedFullFallbackWhenDependenciesAreUnknown() {
        String currentPayload = """
                {"facts":[
                  {"predicate":"component_present","subject":"TCU","object":"ecu","locator":"$.components[0]","evidence_level":"E3","assertion_kind":"static"},
                  {"predicate":"component_present","subject":"DiagnosticECU","object":"ecu","locator":"$.components[1]","evidence_level":"E3","assertion_kind":"static"},
                  {"predicate":"trust_zone","subject":"TCU","object":"external_connected","locator":"$.components[0].trust_zone","evidence_level":"E3","assertion_kind":"static"},
                  {"predicate":"trust_zone","subject":"DiagnosticECU","object":"diagnostic","locator":"$.components[1].trust_zone","evidence_level":"E3","assertion_kind":"static"}
                ]}
                """;
        given(snapshotProvider.fetch("project-1", "snapshot-base"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-base", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));
        given(snapshotProvider.fetch("project-1", "snapshot-current"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-current", "project-1", digest(currentPayload), currentPayload));

        var priorAssessment = assessmentService.assess("project-1", "snapshot-base");
        var result = assessmentService.changeImpact("project-1", "snapshot-base", "snapshot-current");

        assertEquals(1, result.removedFacts().size());
        assertEquals("communicates_with", result.removedFacts().getFirst().predicate());
        assertTrue(result.addedFacts().isEmpty());
        assertEquals(1, result.beforePaths().size());
        assertTrue(result.afterPaths().isEmpty());
        assertEquals(1, result.beforeFindings().size());
        assertTrue(result.afterFindings().isEmpty());
        assertEquals("stale", result.assessmentFreshnessStatus());
        assertEquals(List.of(priorAssessment.id()),
                result.staleAssessments().stream().map(ReasoningRepository.AssessmentFreshness::assessmentId).toList());
        var freshness = repository.assessmentFreshness("project-1").getFirst();
        assertEquals("stale", freshness.status());
        assertEquals("snapshot-current", freshness.supersededBySnapshotId());
        assertEquals("current", repository.assessment("project-1", priorAssessment.id())
                .orElseThrow().findings().getFirst().freshness());
        assertEquals("planned_not_run", result.testPlan().status());
        assertTrue(result.testPlan().fullFallbackRequired());
        assertEquals(List.of(
                "unauthorized_protected_operation",
                "authorized_protected_operation"), result.testPlan().selectedCaseIds());
        assertTrue(result.testPlan().skippedCaseIds().isEmpty());
        assertEquals(1, repository.assessments("project-1").size());
        assertEquals(1, repository.findings("project-1").size());
    }

    @Test
    void unchangedSemanticFactsDoNotMarkAssessmentsStale() {
        given(snapshotProvider.fetch("project-1", "snapshot-base"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-base", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));
        given(snapshotProvider.fetch("project-1", "snapshot-current"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-current", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));
        var priorAssessment = assessmentService.assess("project-1", "snapshot-base");

        var result = assessmentService.changeImpact("project-1", "snapshot-base", "snapshot-current");

        assertEquals("unchanged", result.assessmentFreshnessStatus());
        assertTrue(result.staleAssessments().isEmpty());
        assertEquals("current", repository.assessmentFreshness("project-1").getFirst().status());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM snapshot_change_events", Integer.class));
        assertEquals(priorAssessment.id(), repository.assessmentFreshness("project-1").getFirst().assessmentId());
    }

    @Test
    void digestOnlySnapshotChangeConservativelyMarksPriorAssessmentStale() {
        String metadataOnlyPayload = SNAPSHOT_PAYLOAD.replace("\"facts\":", "\"metadata\":{\"revision\":2},\"facts\":");
        given(snapshotProvider.fetch("project-1", "snapshot-base"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-base", "project-1", digest(SNAPSHOT_PAYLOAD), SNAPSHOT_PAYLOAD));
        given(snapshotProvider.fetch("project-1", "snapshot-current"))
                .willReturn(new WorkspaceSnapshot(
                        "snapshot-current", "project-1", digest(metadataOnlyPayload), metadataOnlyPayload));
        var priorAssessment = assessmentService.assess("project-1", "snapshot-base");

        var result = assessmentService.changeImpact("project-1", "snapshot-base", "snapshot-current");

        assertTrue(result.addedFacts().isEmpty());
        assertTrue(result.removedFacts().isEmpty());
        assertEquals("stale", result.assessmentFreshnessStatus());
        assertEquals(priorAssessment.id(), result.staleAssessments().getFirst().assessmentId());
    }

    private static String digest(String payload) {
        try {
            var digest = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return "sha256:" + java.util.HexFormat.of().formatHex(digest);
        } catch (java.security.NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
