package com.sentinelx.reasoning.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Repository
public class ReasoningRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public ReasoningRepository(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void save(DeterministicAssuranceEngine.Result result) {
        String createdAt = Instant.now().toString();
        jdbc.update("""
                INSERT INTO assessments (id, project_id, snapshot_id, snapshot_digest,
                                         rule_set_version, result_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                result.id(), result.projectId(), result.snapshotId(), result.snapshotDigest(),
                result.ruleSetVersion(), writeJson(result), createdAt);
        for (var finding : result.findings()) {
            jdbc.update("""
                    INSERT INTO reasoning_findings (id, assessment_id, project_id, snapshot_id,
                                                    payload_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    finding.id(), result.id(), result.projectId(), result.snapshotId(),
                    writeJson(finding), createdAt);
        }
        for (var obligation : result.obligations()) {
            jdbc.update("""
                    INSERT INTO reasoning_obligations (id, assessment_id, project_id, snapshot_id,
                                                       payload_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    obligation.id(), result.id(), result.projectId(), result.snapshotId(),
                    writeJson(obligation), createdAt);
        }
        for (var path : result.paths()) {
            jdbc.update("""
                    INSERT INTO attack_paths (id, assessment_id, project_id, snapshot_id,
                                              payload_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    path.id(), result.id(), result.projectId(), result.snapshotId(),
                    writeJson(path), createdAt);
        }
    }

    public List<DeterministicAssuranceEngine.Result> assessments(String projectId) {
        return jdbc.query("""
                SELECT result_json FROM assessments
                WHERE project_id = ? ORDER BY created_at, id
                """, (row, index) -> readResult(row.getString("result_json")), projectId);
    }

    public Optional<DeterministicAssuranceEngine.Result> assessment(String projectId, String id) {
        return jdbc.query("""
                SELECT result_json FROM assessments WHERE project_id = ? AND id = ?
                """, (row, index) -> readResult(row.getString("result_json")), projectId, id)
                .stream().findFirst();
    }

    @Transactional
    public void recordSnapshotChange(
            String projectId,
            String baseSnapshotId,
            String baseSnapshotDigest,
            String currentSnapshotId,
            String currentSnapshotDigest,
            int addedFactCount,
            int removedFactCount) {
        jdbc.update("""
                INSERT INTO snapshot_change_events (
                    id, project_id, base_snapshot_id, base_snapshot_digest,
                    current_snapshot_id, current_snapshot_digest,
                    added_fact_count, removed_fact_count, detected_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                UUID.randomUUID().toString(), projectId, baseSnapshotId, baseSnapshotDigest,
                currentSnapshotId, currentSnapshotDigest, addedFactCount, removedFactCount,
                Instant.now().toString());
    }

    public List<AssessmentFreshness> assessmentFreshness(String projectId) {
        return jdbc.query("""
                SELECT a.id AS assessment_id, a.snapshot_id, a.snapshot_digest,
                       latest_change.current_snapshot_id, latest_change.current_snapshot_digest,
                       latest_change.detected_at
                FROM assessments a
                LEFT JOIN snapshot_change_events latest_change
                  ON latest_change.id = (
                      SELECT candidate.id
                      FROM snapshot_change_events candidate
                      WHERE candidate.project_id = a.project_id
                        AND candidate.base_snapshot_id = a.snapshot_id
                      ORDER BY candidate.detected_at DESC, candidate.id DESC
                      FETCH FIRST 1 ROW ONLY
                  )
                WHERE a.project_id = ?
                ORDER BY a.created_at, a.id
                """,
                (row, index) -> {
                    String changedTo = row.getString("current_snapshot_id");
                    return new AssessmentFreshness(
                            row.getString("assessment_id"),
                            row.getString("snapshot_id"),
                            row.getString("snapshot_digest"),
                            changedTo == null ? "current" : "stale",
                            changedTo,
                            row.getString("current_snapshot_digest"),
                            row.getString("detected_at"));
                },
                projectId);
    }

    public List<JsonNode> findings(String projectId) {
        return payloads("reasoning_findings", projectId);
    }

    public List<JsonNode> paths(String projectId) {
        return payloads("attack_paths", projectId);
    }

    public List<JsonNode> obligations(String projectId) {
        return payloads("reasoning_obligations", projectId);
    }

    @Transactional
    public FindingReview reviewFinding(
            String projectId,
            String findingId,
            String disposition,
            String riskState,
            String assignee,
            String justification,
            String reviewerIdentity) {
        String id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO finding_reviews (
                    id, project_id, finding_id, disposition, risk_state,
                    assignee, justification, reviewer_identity, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, findingId, disposition, riskState,
                assignee, justification, reviewerIdentity, Instant.now().toString());
        return findingReview(projectId, findingId, id);
    }

    public Optional<FindingReview> latestFindingReview(String projectId, String findingId) {
        return jdbc.query("""
                SELECT id, project_id, finding_id, disposition, risk_state,
                       assignee, justification, reviewer_identity, created_at
                FROM finding_reviews
                WHERE project_id = ? AND finding_id = ?
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                (row, index) -> findingReviewRow(row),
                projectId, findingId).stream().findFirst();
    }

    public List<FindingReview> findingReviews(String projectId, String findingId) {
        return jdbc.query("""
                SELECT id, project_id, finding_id, disposition, risk_state,
                       assignee, justification, reviewer_identity, created_at
                FROM finding_reviews
                WHERE project_id = ? AND finding_id = ?
                ORDER BY created_at, id
                """,
                (row, index) -> findingReviewRow(row),
                projectId, findingId);
    }

    private FindingReview findingReview(String projectId, String findingId, String id) {
        return jdbc.queryForObject("""
                SELECT id, project_id, finding_id, disposition, risk_state,
                       assignee, justification, reviewer_identity, created_at
                FROM finding_reviews WHERE project_id = ? AND finding_id = ? AND id = ?
                """,
                (row, index) -> findingReviewRow(row),
                projectId, findingId, id);
    }

    private FindingReview findingReviewRow(java.sql.ResultSet row) throws java.sql.SQLException {
        return new FindingReview(
                row.getString("id"),
                row.getString("project_id"),
                row.getString("finding_id"),
                row.getString("disposition"),
                row.getString("risk_state"),
                row.getString("assignee"),
                row.getString("justification"),
                row.getString("reviewer_identity"),
                row.getString("created_at"));
    }

    private List<JsonNode> payloads(String table, String projectId) {
        return jdbc.query("""
                SELECT payload_json FROM %s WHERE project_id = ? ORDER BY created_at, id
                """.formatted(table),
                (row, index) -> readJson(row.getString("payload_json")), projectId);
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Unable to serialize reasoning result", exception);
        }
    }

    private DeterministicAssuranceEngine.Result readResult(String json) {
        try {
            return objectMapper.readValue(json, DeterministicAssuranceEngine.Result.class);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Unable to read stored reasoning assessment", exception);
        }
    }

    private JsonNode readJson(String json) {
        try {
            return objectMapper.readTree(json);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Unable to read stored reasoning evidence", exception);
        }
    }

    public record AssessmentFreshness(
            String assessmentId,
            String snapshotId,
            String snapshotDigest,
            String status,
            String supersededBySnapshotId,
            String supersededBySnapshotDigest,
            String detectedAt) { }

    public record FindingReview(
            String id,
            String projectId,
            String findingId,
            String disposition,
            String riskState,
            String assignee,
            String justification,
            String reviewerIdentity,
            String createdAt) { }
}
