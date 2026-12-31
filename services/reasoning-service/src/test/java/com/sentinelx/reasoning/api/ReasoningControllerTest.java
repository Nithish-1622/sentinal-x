package com.sentinelx.reasoning.api;

import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class ReasoningControllerTest {
    @Test
    void findingKeepsUnknownAuthorizationVisible() {
        var controller = new ReasoningController();
        var finding = controller.findings("demo-project").getFirst();
        assertEquals("F-0001", finding.get("id"));
        assertEquals("under_investigation", finding.get("disposition"));
    }

    @Test
    void assessmentPreservesThreeValuedUnknown() {
        var controller = new ReasoningController();
        var assessment = controller.assess("demo-project", Map.of("snapshot_id", "SNAP-DEMO"));
        assertEquals("UNKNOWN", assessment.get("authorization_enforced"));
        assertEquals("SATISFIED", assessment.get("route_state"));
    }

    @Test
    void whatIfIsPredictionOnly() {
        var controller = new ReasoningController();
        var prediction = controller.whatIf("demo-project", Map.of("mitigation", "authorization"));
        assertEquals("PREDICTION_ONLY", prediction.get("evidence"));
    }
}
