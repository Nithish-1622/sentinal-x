package com.sentinelx.reasoning.api;

import com.sentinelx.reasoning.domain.AssuranceAssessmentService;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.AuthorizationOverride;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.ChangeImpactResult;
import com.sentinelx.reasoning.domain.AssuranceAssessmentService.WhatIfResult;
import com.sentinelx.reasoning.domain.DeterministicAssuranceEngine;
import com.sentinelx.reasoning.domain.ReasoningRepository;
import com.sentinelx.reasoning.domain.ReasoningRepository.AssessmentFreshness;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1")
public class ReasoningController {
    private final AssuranceAssessmentService assessmentService;
    private final ReasoningRepository repository;

    public ReasoningController(AssuranceAssessmentService assessmentService, ReasoningRepository repository) {
        this.assessmentService = assessmentService;
        this.repository = repository;
    }

    @GetMapping("/projects/{projectId}/findings")
    public List<JsonNode> findings(@PathVariable String projectId) {
        return repository.findings(projectId);
    }

    @GetMapping("/projects/{projectId}/assessments")
    public List<DeterministicAssuranceEngine.Result> assessments(@PathVariable String projectId) {
        return repository.assessments(projectId);
    }

    @GetMapping("/projects/{projectId}/assessment-freshness")
    public List<AssessmentFreshness> assessmentFreshness(@PathVariable String projectId) {
        return repository.assessmentFreshness(projectId);
    }

    @GetMapping("/projects/{projectId}/assessments/{assessmentId}")
    public DeterministicAssuranceEngine.Result assessment(
            @PathVariable String projectId, @PathVariable String assessmentId) {
        return repository.assessment(projectId, assessmentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown assessment"));
    }

    @PostMapping("/projects/{projectId}/assessments")
    public DeterministicAssuranceEngine.Result assess(
            @PathVariable String projectId, @Valid @RequestBody AssessmentRequest request) {
        return assessmentService.assess(projectId, request.snapshotId());
    }

    @PostMapping("/projects/{projectId}/change-impact")
    public ChangeImpactResult changeImpact(
            @PathVariable String projectId, @Valid @RequestBody ChangeImpactRequest request) {
        return assessmentService.changeImpact(
                projectId, request.baseSnapshotId(), request.currentSnapshotId());
    }

    @GetMapping("/projects/{projectId}/paths")
    public List<JsonNode> paths(@PathVariable String projectId) {
        return repository.paths(projectId);
    }

    @GetMapping("/projects/{projectId}/obligations")
    public List<JsonNode> obligations(@PathVariable String projectId) {
        return repository.obligations(projectId);
    }

    @PostMapping("/projects/{projectId}/findings/{findingId}/reviews")
    public ReasoningRepository.FindingReview reviewFinding(
            @PathVariable String projectId,
            @PathVariable String findingId,
            @RequestHeader(value = "X-Reviewer-Identity", required = false) String reviewerIdentity,
            @Valid @RequestBody FindingReviewRequest request) {
        if (reviewerIdentity == null || reviewerIdentity.isBlank() || reviewerIdentity.length() > 255) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Authenticated reviewer identity is required");
        }
        if (!List.of("under_investigation", "affected", "not_affected", "fixed")
                .contains(request.disposition())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported finding disposition");
        }
        if (!List.of("unknown", "low", "medium", "high", "critical")
                .contains(request.riskState())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported qualitative risk state");
        }
        if (request.disposition().equals("fixed") && request.riskState().equals("unknown")) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "A fixed finding requires a non-unknown risk disposition");
        }
        return repository.reviewFinding(
                projectId,
                findingId,
                request.disposition(),
                request.riskState(),
                request.assignee(),
                request.justification(),
                reviewerIdentity.trim());
    }

    @GetMapping("/projects/{projectId}/findings/{findingId}/reviews")
    public List<ReasoningRepository.FindingReview> findingReviews(
            @PathVariable String projectId,
            @PathVariable String findingId) {
        return repository.findingReviews(projectId, findingId);
    }

    @PostMapping("/projects/{projectId}/what-if")
    public WhatIfResult whatIf(
            @PathVariable String projectId, @Valid @RequestBody WhatIfRequest request) {
        return assessmentService.whatIf(projectId, request.snapshotId(), request.authorizationOverrides().stream()
                .map(override -> new AuthorizationOverride(override.target(), override.state()))
                .toList());
    }

    @GetMapping("/health/live")
    public Map<String, String> live() {
        return Map.of("status", "live");
    }

    public record AssessmentRequest(@NotBlank String snapshotId) { }

    public record ChangeImpactRequest(
            @NotBlank @Size(max = 128) String baseSnapshotId,
            @NotBlank @Size(max = 128) String currentSnapshotId) { }

    public record WhatIfRequest(
            @NotBlank @Size(max = 128) String snapshotId,
            @NotEmpty @Size(max = 32) List<@Valid AuthorizationAssumption> authorizationOverrides) { }

    public record AuthorizationAssumption(
            @NotBlank @Size(max = 128) String target,
            @NotBlank @Pattern(regexp = "SATISFIED|UNSATISFIED|UNKNOWN") String state) { }

    public record FindingReviewRequest(
            @Pattern(regexp = "under_investigation|affected|not_affected|fixed") String disposition,
            @Pattern(regexp = "unknown|low|medium|high|critical") String riskState,
            @Size(max = 255) String assignee,
            @NotBlank @Size(max = 2000) String justification) { }
}
