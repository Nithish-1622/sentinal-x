package com.sentinelx.reasoning.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class DeterministicAssuranceEngineTest {
    private final DeterministicAssuranceEngine engine = createEngine();

    @Test
    void preservesUnknownForDeclaredControlAndProducesConditionalEvidenceTrace() {
        var result = engine.analyze("project-1", "snapshot-1", digest(), routeFacts("declared"));

        assertEquals(1, result.paths().size());
        assertEquals("conditional", result.paths().getFirst().status());
        assertEquals(List.of("TCU", "Gateway", "DiagnosticECU"), result.paths().getFirst().nodes());
        assertEquals("UNKNOWN", result.paths().getFirst().prerequisites().getLast().state());
        assertEquals(1, result.findings().size());
        assertEquals("potential_threat", result.findings().getFirst().classification());
        assertEquals("UNKNOWN", result.findings().getFirst().riskState());
        assertEquals(List.of("SX-KNOWLEDGE-DIAG-AUTH-001"),
                result.findings().getFirst().knowledgeEntryIds());
        assertEquals(1, result.obligations().size());
        assertEquals("pending_review", result.obligations().getFirst().status());
        assertEquals("unauthorized request rejected", result.obligations().getFirst().adversarialOracle());
        assertEquals("authorized request succeeds", result.obligations().getFirst().benignOracle());
        assertTrue(result.findings().getFirst().evidence().contains("$.connections[0]"));
        assertTrue(result.searchComplete());
    }

    @Test
    void staticSatisfiedAuthorizationBlocksPathWithoutPromotingThreat() {
        var result = engine.analyze("project-1", "snapshot-1", digest(), routeFacts("SATISFIED"));

        assertEquals("blocked", result.paths().getFirst().status());
        assertEquals("SATISFIED", result.paths().getFirst().prerequisites().getLast().state());
        assertTrue(result.findings().isEmpty());
        assertTrue(result.obligations().isEmpty());
    }

    @Test
    void staticUnsatisfiedAuthorizationLeavesPotentialThreatSupported() {
        var result = engine.analyze("project-1", "snapshot-1", digest(), routeFacts("UNSATISFIED"));

        assertEquals("supported", result.paths().getFirst().status());
        assertEquals(1, result.findings().size());
        assertEquals("potential_threat", result.findings().getFirst().classification());
    }

    @Test
    void counterfactualAssumptionChangesPredictionWithoutChangingStaticAssessment() {
        var facts = routeFacts("declared");
        var before = engine.analyze("project-1", "snapshot-1", digest(), facts);
        var predicted = engine.analyze(
                "project-1", "snapshot-1", digest(), facts,
                Map.of("DiagnosticECU", TruthState.SATISFIED));
        var unchanged = engine.analyze("project-1", "snapshot-1", digest(), facts);

        assertEquals("conditional", before.paths().getFirst().status());
        assertEquals("blocked", predicted.paths().getFirst().status());
        assertEquals("SATISFIED", predicted.paths().getFirst().prerequisites().getLast().state());
        assertTrue(predicted.findings().isEmpty());
        assertEquals("conditional", unchanged.paths().getFirst().status());
        assertEquals("UNKNOWN", unchanged.paths().getFirst().prerequisites().getLast().state());
    }

    @Test
    void reportsCoverageInsteadOfInventingAPathWhenNoDiagnosticRouteExists() {
        var facts = List.of(
                fact("component_present", "TCU", "ecu", "$.components[0]", "E3", "static", null, null),
                fact("trust_zone", "TCU", "external_connected", "$.components[0].trust_zone", "E3", "static", null, null));

        var result = engine.analyze("project-1", "snapshot-1", digest(), facts);

        assertTrue(result.paths().isEmpty());
        assertTrue(result.findings().isEmpty());
        assertTrue(result.coverageFlags().contains("no_diagnostic_zone"));
    }

    @Test
    void cycleDoesNotCreateAnUnboundedOrFalseRoute() {
        var facts = new ArrayList<>(List.of(
                fact("component_present", "TCU", "ecu", "$.components[0]", "E3", "static", null, null),
                fact("component_present", "Gateway", "ecu", "$.components[1]", "E3", "static", null, null),
                fact("trust_zone", "TCU", "external_connected", "$.components[0].trust_zone", "E3", "static", null, null),
                fact("communicates_with", "TCU", "Gateway", "$.connections[0]", "E3", "static", null, null),
                fact("communicates_with", "Gateway", "TCU", "$.connections[1]", "E3", "static", null, null)));

        var result = engine.analyze("project-1", "snapshot-1", digest(), facts);

        assertTrue(result.searchComplete());
        assertTrue(result.paths().isEmpty());
    }

    @Test
    void declaredConnectionDoesNotBecomeAStaticReachabilityFact() {
        var facts = new ArrayList<>(routeFacts("declared"));
        facts.removeIf(fact -> fact.predicate().equals("communicates_with"));
        facts.add(fact("communicates_with", "TCU", "Gateway", "$.claims[0]", "E1", "declared", "connected", null));
        facts.add(fact("communicates_with", "Gateway", "DiagnosticECU",
                "$.claims[1]", "E1", "declared", "connected", null));

        var result = engine.analyze("project-1", "snapshot-1", digest(), facts);

        assertTrue(result.paths().isEmpty());
        assertTrue(result.diagnostics().contains("NON_STATIC_CONNECTION_IGNORED:TCU->Gateway"));
    }

    @Test
    void triStateLogicDoesNotTreatUnknownAsTrueOrFalse() {
        assertEquals(TruthState.UNKNOWN, TruthState.UNKNOWN.negate());
        assertEquals(TruthState.UNKNOWN, TruthState.and(TruthState.SATISFIED, TruthState.UNKNOWN));
        assertEquals(TruthState.UNKNOWN, TruthState.or(TruthState.UNSATISFIED, TruthState.UNKNOWN));
        assertEquals(TruthState.UNSATISFIED, TruthState.and(TruthState.UNSATISFIED, TruthState.UNKNOWN));
        assertEquals(TruthState.SATISFIED, TruthState.or(TruthState.SATISFIED, TruthState.UNKNOWN));
    }

    private static List<DeterministicAssuranceEngine.Fact> routeFacts(String control) {
        var facts = new ArrayList<>(List.of(
                fact("component_present", "TCU", "ecu", "$.components[0]", "E3", "static", null, null),
                fact("component_present", "Gateway", "ecu", "$.components[1]", "E3", "static", null, null),
                fact("component_present", "DiagnosticECU", "ecu", "$.components[2]", "E3", "static", null, null),
                fact("trust_zone", "TCU", "external_connected", "$.components[0].trust_zone", "E3", "static", null, null),
                fact("trust_zone", "DiagnosticECU", "diagnostic", "$.components[2].trust_zone", "E3", "static", null, null),
                fact("communicates_with", "TCU", "Gateway", "$.connections[0]", "E3", "static", null, null),
                fact("communicates_with", "Gateway", "DiagnosticECU", "$.connections[1]", "E3", "static", null, null)));
        facts.add(fact("authorization_enforced", "DiagnosticECU", "SATISFIED",
                "$.constraints[0]", "E1", "declared", "SATISFIED", "UNKNOWN"));
        if (!"declared".equals(control)) {
            facts.set(facts.size() - 1, fact("authorization_enforced", "DiagnosticECU", control,
                    "$.static[0]", "E3", "static", null, control));
        }
        return facts;
    }

    private static DeterministicAssuranceEngine.Fact fact(
            String predicate,
            String subject,
            String object,
            String locator,
            String evidence,
            String assertion,
            String declared,
            String state) {
        return new DeterministicAssuranceEngine.Fact(
                predicate, subject, object, locator, evidence, assertion, declared, state);
    }

    private static String digest() {
        return "sha256:" + "a".repeat(64);
    }

    private static DeterministicAssuranceEngine createEngine() {
        var catalog = mock(KnowledgeCatalog.class);
        when(catalog.entryIdsForRule("AUTO-DIAG-001"))
                .thenReturn(List.of("SX-KNOWLEDGE-DIAG-AUTH-001"));
        return new DeterministicAssuranceEngine(catalog);
    }
}
