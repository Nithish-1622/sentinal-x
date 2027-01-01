package com.sentinelx.reasoning.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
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

    public List<JsonNode> findings(String projectId) {
        return payloads("reasoning_findings", projectId);
    }

    public List<JsonNode> paths(String projectId) {
        return payloads("attack_paths", projectId);
    }

    public List<JsonNode> obligations(String projectId) {
        return payloads("reasoning_obligations", projectId);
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
}
