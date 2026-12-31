package com.sentinelx.workspace.api;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class WorkspaceController {
    private final JdbcTemplate jdbc;

    public WorkspaceController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        jdbc.update("""
                INSERT INTO projects (id, name, domain, scope, project_role, archived_at, created_at)
                SELECT ?, ?, ?, ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = ?)
                """,
                "demo-project", "Synthetic Automotive Demo", "automotive",
                "TCU to diagnostic ECU", "engineer", null, Instant.now().toString(), "demo-project");
    }

    @GetMapping("/projects")
    public List<Map<String, Object>> projects() {
        return jdbc.queryForList("""
                SELECT id, name, domain, scope, project_role AS role, archived_at
                FROM projects ORDER BY created_at, id
                """);
    }

    @PostMapping("/projects")
    public Map<String, Object> createProject(@RequestBody Map<String, Object> body) {
        String id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO projects (id, name, domain, scope, project_role, archived_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                id, value(body, "name", "Untitled project"), value(body, "domain", "automotive"),
                value(body, "scope", ""), "engineer", null, Instant.now().toString());
        return jdbc.queryForMap("""
                SELECT id, name, domain, scope, project_role AS role, archived_at FROM projects WHERE id = ?
                """, id);
    }

    @GetMapping("/projects/{projectId}/artifacts")
    public List<Map<String, Object>> artifacts(@PathVariable String projectId) {
        requireProject(projectId);
        return jdbc.queryForList("""
                SELECT id, project_id, logical_path, kind, content_hash, status, created_at
                FROM artifacts WHERE project_id = ? ORDER BY created_at, id
                """, projectId);
    }

    @PostMapping("/projects/{projectId}/artifacts")
    public Map<String, Object> registerArtifact(@PathVariable String projectId,
                                                @RequestBody Map<String, Object> body) {
        requireProject(projectId);
        String id = UUID.randomUUID().toString();
        String createdAt = Instant.now().toString();
        jdbc.update("""
                INSERT INTO artifacts (id, project_id, logical_path, kind, content_hash, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, value(body, "logical_path", "fixture.json"),
                value(body, "kind", "application/json"), value(body, "content_hash", "unknown"),
                "registered", createdAt);
        return jdbc.queryForMap("""
                SELECT id, project_id, logical_path, kind, content_hash, status, created_at
                FROM artifacts WHERE id = ?
                """, id);
    }

    @GetMapping("/projects/{projectId}/snapshots")
    public List<Map<String, Object>> snapshots(@PathVariable String projectId) {
        requireProject(projectId);
        return jdbc.queryForList("""
                SELECT id, project_id, schema_version, canonical_digest, coverage_flags, status, published_at
                FROM snapshots WHERE project_id = ? ORDER BY published_at, id
                """, projectId);
    }

    @PostMapping("/projects/{projectId}/snapshots")
    public Map<String, Object> publishSnapshot(@PathVariable String projectId,
                                               @RequestBody Map<String, Object> body) {
        requireProject(projectId);
        String id = UUID.randomUUID().toString();
        String canonicalDigest = sha256Canonical(body);
        String coverageFlags = body.getOrDefault("coverage_flags", List.of()).toString();
        String publishedAt = Instant.now().toString();
        jdbc.update("""
                INSERT INTO snapshots (id, project_id, schema_version, canonical_digest, coverage_flags, status, published_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, "1.0", canonicalDigest, coverageFlags, "published", publishedAt);
        return jdbc.queryForMap("""
                SELECT id, project_id, schema_version, canonical_digest, coverage_flags, status, published_at
                FROM snapshots WHERE id = ?
                """, id);
    }

    @PostMapping("/projects/{projectId}/approvals")
    public Map<String, Object> approve(@PathVariable String projectId,
                                       @RequestBody Map<String, Object> body) {
        requireProject(projectId);
        if (!"reviewer".equals(body.get("role"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only a reviewer may approve test plans");
        }
        String id = UUID.randomUUID().toString();
        String timestamp = Instant.now().toString();
        jdbc.update("""
                INSERT INTO approvals (id, project_id, actor, subject_kind, subject_digest, outcome, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, value(body, "actor", "unknown"), "test_plan",
                value(body, "subject_digest", ""), "approved", timestamp);
        return jdbc.queryForMap("""
                SELECT id, project_id, actor, subject_kind, subject_digest, outcome, created_at AS timestamp
                FROM approvals WHERE id = ?
                """, id);
    }

    @GetMapping("/projects/{projectId}/overview")
    public Map<String, Object> overview(@PathVariable String projectId) {
        requireProject(projectId);
        long artifactCount = count("artifacts", projectId);
        long snapshotCount = count("snapshots", projectId);
        return Map.of("project_id", projectId, "artifact_count", artifactCount,
                "snapshot_count", snapshotCount, "finding_count", 1,
                "stale_count", 0, "run_count", 0);
    }

    @GetMapping("/health/live")
    public Map<String, Object> live() {
        return Map.of("status", "live");
    }

    private long count(String table, String projectId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE project_id = ?",
                Long.class, projectId);
    }

    private void requireProject(String projectId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM projects WHERE id = ?",
                Long.class, projectId);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown project");
        }
    }

    private static String value(Map<String, Object> body, String key, String fallback) {
        Object value = body.get(key);
        return value == null ? fallback : value.toString();
    }

    static String sha256Canonical(Map<String, Object> body) {
        String canonical = body.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(entry -> entry.getKey() + "=" + entry.getValue())
                .reduce((left, right) -> left + "|" + right)
                .orElse("");
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(canonical.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder("sha256:");
            for (byte value : digest) {
                hex.append(String.format("%02x", value));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
