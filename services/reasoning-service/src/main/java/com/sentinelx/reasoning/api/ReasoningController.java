package com.sentinelx.reasoning.api;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class ReasoningController {
    private final Map<String, Map<String, Object>> assessments = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> findings = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> obligations = new ConcurrentHashMap<>();

    @GetMapping("/projects/{projectId}/findings")
    public List<Map<String, Object>> findings(@PathVariable String projectId) {
        var demo = new HashMap<String, Object>();
        demo.put("id", "F-0001");
        demo.put("project_id", projectId);
        demo.put("snapshot_id", "SNAP-DEMO");
        demo.put("classification", "potential_threat");
        demo.put("disposition", "under_investigation");
        demo.put("freshness", "current");
        demo.put("title", "Potential unauthorized diagnostic access");
        demo.put("evidence", List.of("EV-REQ-001", "EV-ARXML-001"));
        demo.put("missing_evidence", List.of("authorization_enforced implementation evidence"));
        demo.put("rule_ids", List.of("AUTO-DIAG-001"));
        demo.put("confidence", "medium");
        return List.of(demo);
    }

    @PostMapping("/projects/{projectId}/assessments")
    public Map<String, Object> assess(@PathVariable String projectId,
                                      @RequestBody Map<String, Object> body) {
        String id = UUID.randomUUID().toString();
        Map<String, Object> assessment = Map.of(
                "id", id,
                "project_id", projectId,
                "snapshot_id", body.getOrDefault("snapshot_id", "SNAP-DEMO").toString(),
                "status", "completed",
                "authorization_enforced", "UNKNOWN",
                "route_state", "SATISFIED",
                "finding_id", "F-0001",
                "derivation", List.of("external_entry_point(TCU)", "route(TCU,Gateway,DiagnosticECU)",
                        "authorization_enforced(...)=UNKNOWN"),
                "completed_at", Instant.now().toString());
        assessments.put(id, assessment);
        return assessment;
    }

    @GetMapping("/projects/{projectId}/paths")
    public List<Map<String, Object>> paths(@PathVariable String projectId) {
        return List.of(Map.of(
                "id", "AP-001",
                "project_id", projectId,
                "goal", "Unauthorized diagnostic access",
                "status", "conditional",
                "truncated", false,
                "nodes", List.of("TCU", "Gateway", "DiagnosticECU"),
                "prerequisites", List.of(
                        Map.of("predicate", "route_reachable", "state", "SATISFIED"),
                        Map.of("predicate", "authorization_enforced", "state", "UNKNOWN"))));
    }

    @GetMapping("/projects/{projectId}/obligations")
    public List<Map<String, Object>> obligations(@PathVariable String projectId) {
        return List.of(Map.of(
                "id", "OB-UDS-001",
                "finding_id", "F-0001",
                "intended_property", "Protected diagnostic operations are rejected before authorization",
                "adversarial_oracle", "unauthorized request rejected",
                "benign_oracle", "authorized request succeeds",
                "status", "pending_review"));
    }

    @PostMapping("/projects/{projectId}/what-if")
    public Map<String, Object> whatIf(@PathVariable String projectId,
                                      @RequestBody Map<String, Object> body) {
        String mitigation = body.getOrDefault("mitigation", "authorize protected operations").toString();
        return Map.of("project_id", projectId,
                "predicted_effect", "AP-001 may close if authorization_enforced is SATISFIED",
                "evidence", "PREDICTION_ONLY",
                "mitigation", mitigation,
                "functional_constraints", List.of("authorized diagnostic request must continue to succeed"));
    }

    @GetMapping("/health/live")
    public Map<String, Object> live() {
        return Map.of("status", "live");
    }
}
