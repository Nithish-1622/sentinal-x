package com.sentinelx.reasoning.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class AssuranceAssessmentService {
    private static final Pattern SHA256 = Pattern.compile("sha256:[0-9a-f]{64}");
    private static final int MAX_FACTS = 10_000;

    private final SnapshotProvider snapshotProvider;
    private final DeterministicAssuranceEngine engine;
    private final ReasoningRepository repository;
    private final ObjectMapper objectMapper;

    public AssuranceAssessmentService(
            SnapshotProvider snapshotProvider,
            DeterministicAssuranceEngine engine,
            ReasoningRepository repository,
            ObjectMapper objectMapper) {
        this.snapshotProvider = snapshotProvider;
        this.engine = engine;
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public DeterministicAssuranceEngine.Result assess(String projectId, String snapshotId) {
        var input = loadAnalysisInput(projectId, snapshotId);
        var result = engine.analyze(
                projectId, snapshotId, input.snapshot().canonicalDigest(), input.facts());
        repository.save(result);
        return result;
    }

    public ChangeImpactResult changeImpact(String projectId, String baseSnapshotId, String currentSnapshotId) {
        if (baseSnapshotId == null || baseSnapshotId.isBlank()
                || currentSnapshotId == null || currentSnapshotId.isBlank()
                || baseSnapshotId.equals(currentSnapshotId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Distinct base and current snapshot IDs are required");
        }

        var baseInput = loadAnalysisInput(projectId, baseSnapshotId);
        var currentInput = loadAnalysisInput(projectId, currentSnapshotId);
        var baseResult = engine.analyze(
                projectId, baseSnapshotId, baseInput.snapshot().canonicalDigest(), baseInput.facts());
        var currentResult = engine.analyze(
                projectId, currentSnapshotId, currentInput.snapshot().canonicalDigest(), currentInput.facts());

        Map<String, DeterministicAssuranceEngine.Fact> baseFacts = indexFacts(baseInput.facts());
        Map<String, DeterministicAssuranceEngine.Fact> currentFacts = indexFacts(currentInput.facts());
        List<DeterministicAssuranceEngine.Fact> addedFacts = currentFacts.entrySet().stream()
                .filter(entry -> !baseFacts.containsKey(entry.getKey()))
                .map(Map.Entry::getValue)
                .toList();
        List<DeterministicAssuranceEngine.Fact> removedFacts = baseFacts.entrySet().stream()
                .filter(entry -> !currentFacts.containsKey(entry.getKey()))
                .map(Map.Entry::getValue)
                .toList();

        boolean snapshotChanged = !baseInput.snapshot().canonicalDigest()
                .equals(currentInput.snapshot().canonicalDigest());
        if (snapshotChanged) {
            repository.recordSnapshotChange(
                    projectId,
                    baseSnapshotId,
                    baseInput.snapshot().canonicalDigest(),
                    currentSnapshotId,
                    currentInput.snapshot().canonicalDigest(),
                    addedFacts.size(),
                    removedFacts.size());
        }
        List<ReasoningRepository.AssessmentFreshness> staleAssessments = repository.assessmentFreshness(projectId).stream()
                .filter(item -> item.snapshotId().equals(baseSnapshotId) && item.status().equals("stale"))
                .toList();
        String freshnessStatus = !staleAssessments.isEmpty()
                ? "stale"
                : snapshotChanged ? "no_prior_assessments" : "unchanged";

        return new ChangeImpactResult(
                projectId,
                baseSnapshotId,
                baseInput.snapshot().canonicalDigest(),
                currentSnapshotId,
                currentInput.snapshot().canonicalDigest(),
                addedFacts,
                removedFacts,
                baseResult.paths(),
                currentResult.paths(),
                baseResult.findings(),
                currentResult.findings(),
                freshnessStatus,
                staleAssessments,
                new ConservativeTestPlan(
                        "planned_not_run",
                        true,
                        List.of("unauthorized_protected_operation", "authorized_protected_operation"),
                        List.of(),
                        "Fact-to-test reverse dependencies are unavailable; retain the full synthetic oracle scope."));
    }

    private Map<String, DeterministicAssuranceEngine.Fact> indexFacts(
            List<DeterministicAssuranceEngine.Fact> facts) {
        Map<String, DeterministicAssuranceEngine.Fact> indexed = new TreeMap<>();
        for (DeterministicAssuranceEngine.Fact fact : facts) {
            try {
                indexed.put(objectMapper.writeValueAsString(fact), fact);
            } catch (JacksonException exception) {
                throw new IllegalStateException("Validated snapshot fact could not be serialized", exception);
            }
        }
        return indexed;
    }

    public WhatIfResult whatIf(String projectId, String snapshotId, List<AuthorizationOverride> overrides) {
        if (overrides == null || overrides.isEmpty() || overrides.size() > 32) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "What-if analysis requires between 1 and 32 authorization assumptions");
        }
        var input = loadAnalysisInput(projectId, snapshotId);
        var diagnosticTargets = input.facts().stream()
                .filter(fact -> "trust_zone".equals(fact.predicate())
                        && "diagnostic".equalsIgnoreCase(fact.object())
                        && "E3".equals(fact.evidenceLevel())
                        && "static".equals(fact.assertionKind()))
                .map(DeterministicAssuranceEngine.Fact::subject)
                .collect(Collectors.toSet());
        Map<String, TruthState> states = new TreeMap<>();
        for (AuthorizationOverride override : overrides) {
            if (override == null || override.target() == null
                    || !diagnosticTargets.contains(override.target())) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Authorization assumptions must target a statically evidenced diagnostic component");
            }
            TruthState state;
            try {
                state = TruthState.valueOf(override.state());
            } catch (IllegalArgumentException | NullPointerException exception) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Authorization assumption state must be SATISFIED, UNSATISFIED, or UNKNOWN", exception);
            }
            if (states.putIfAbsent(override.target(), state) != null) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "A component may have only one authorization assumption");
            }
        }

        var snapshot = input.snapshot();
        var before = engine.analyze(projectId, snapshotId, snapshot.canonicalDigest(), input.facts());
        var after = engine.analyze(projectId, snapshotId, snapshot.canonicalDigest(), input.facts(), states);
        List<String> assumptions = states.entrySet().stream()
                .map(entry -> "authorization_enforced for " + entry.getKey() + " is " + entry.getValue())
                .toList();
        return new WhatIfResult(
                projectId,
                snapshotId,
                snapshot.canonicalDigest(),
                true,
                assumptions,
                before.paths(),
                after.paths(),
                List.of(
                        "Counterfactual assumptions do not alter snapshot evidence or assessment findings.",
                        "No revised artifact, build, or simulator run was executed."));
    }

    private AnalysisInput loadAnalysisInput(String projectId, String snapshotId) {
        WorkspaceSnapshot snapshot;
        try {
            snapshot = snapshotProvider.fetch(projectId, snapshotId);
        } catch (SnapshotNotFoundException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, exception.getMessage(), exception);
        } catch (SnapshotServiceException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, exception.getMessage(), exception);
        }
        if (!projectId.equals(snapshot.projectId()) || !snapshotId.equals(snapshot.id())) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Workspace returned a snapshot outside the requested project scope");
        }
        if (snapshot.canonicalDigest() == null || !SHA256.matcher(snapshot.canonicalDigest()).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Workspace returned an invalid snapshot digest");
        }
        if (!snapshot.canonicalDigest().equals(snapshotDigest(snapshot.snapshotPayload()))) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Workspace snapshot payload does not match its canonical digest");
        }

        JsonNode payload = readSnapshot(snapshot.snapshotPayload());
        if (payload == null || !payload.isObject()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Workspace snapshot payload must be a JSON object");
        }
        JsonNode factsNode = payload.path("facts");
        if (factsNode == null || !factsNode.isArray()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot must contain a facts array");
        }
        if (factsNode.size() > MAX_FACTS) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot exceeds the reasoning fact limit");
        }

        List<DeterministicAssuranceEngine.Fact> facts;
        try {
            facts = objectMapper.treeToValue(
                    factsNode, new TypeReference<List<DeterministicAssuranceEngine.Fact>>() { });
        } catch (JacksonException exception) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot contains facts with an invalid shape", exception);
        }
        return new AnalysisInput(snapshot, facts);
    }

    private JsonNode readSnapshot(String snapshotPayload) {
        try {
            return objectMapper.readTree(snapshotPayload);
        } catch (JacksonException | IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Workspace returned an invalid snapshot payload", exception);
        }
    }

    private static String snapshotDigest(String snapshotPayload) {
        if (snapshotPayload == null) {
            return "";
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(snapshotPayload.getBytes(StandardCharsets.UTF_8));
            return "sha256:" + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private record AnalysisInput(WorkspaceSnapshot snapshot, List<DeterministicAssuranceEngine.Fact> facts) { }

    public record AuthorizationOverride(String target, String state) { }

    public record ConservativeTestPlan(
            String status,
            boolean fullFallbackRequired,
            List<String> selectedCaseIds,
            List<String> skippedCaseIds,
            String selectionReason) { }

    public record ChangeImpactResult(
            String projectId,
            String baseSnapshotId,
            String baseSnapshotDigest,
            String currentSnapshotId,
            String currentSnapshotDigest,
            List<DeterministicAssuranceEngine.Fact> addedFacts,
            List<DeterministicAssuranceEngine.Fact> removedFacts,
            List<DeterministicAssuranceEngine.PathResult> beforePaths,
            List<DeterministicAssuranceEngine.PathResult> afterPaths,
            List<DeterministicAssuranceEngine.Finding> beforeFindings,
            List<DeterministicAssuranceEngine.Finding> afterFindings,
            String assessmentFreshnessStatus,
            List<ReasoningRepository.AssessmentFreshness> staleAssessments,
            ConservativeTestPlan testPlan) { }

    public record WhatIfResult(
            String projectId,
            String snapshotId,
            String snapshotDigest,
            boolean counterfactualOnly,
            List<String> assumptions,
            List<DeterministicAssuranceEngine.PathResult> before,
            List<DeterministicAssuranceEngine.PathResult> after,
            List<String> limitations) { }
}
