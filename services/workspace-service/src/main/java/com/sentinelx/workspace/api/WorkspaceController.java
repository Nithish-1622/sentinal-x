package com.sentinelx.workspace.api;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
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
    private final Map<String, Map<String, Object>> projects = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> artifacts = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> snapshots = new ConcurrentHashMap<>();
    private final Map<String, Map<String, Object>> approvals = new ConcurrentHashMap<>();

    public WorkspaceController() {
        var demo = new HashMap<String, Object>();
        demo.put("id", "demo-project");
        demo.put("name", "Synthetic Automotive Demo");
        demo.put("domain", "automotive");
        demo.put("scope", "TCU to diagnostic ECU");
        demo.put("role", "engineer");
        demo.put("archived_at", null);
        projects.put("demo-project", demo);
    }

    @GetMapping("/projects")
    public List<Map<String, Object>> projects() {
        return List.copyOf(projects.values());
    }

    @PostMapping("/projects")
    public Map<String, Object> createProject(@RequestBody Map<String, Object> body) {
        String id = UUID.randomUUID().toString();
        Map<String, Object> project = Map.of("id", id,
                "name", body.getOrDefault("name", "Untitled project").toString(),
                "domain", body.getOrDefault("domain", "automotive").toString(),
                "scope", body.getOrDefault("scope", "").toString(),
                "role", "engineer", "archived_at", null);
        projects.put(id, project);
        return project;
    }

    @GetMapping("/projects/{projectId}/artifacts")
    public List<Map<String, Object>> artifacts(@PathVariable String projectId) {
        requireProject(projectId);
        return artifacts.values().stream()
                .filter(a -> projectId.equals(a.get("project_id")))
                .toList();
    }

    @PostMapping("/projects/{projectId}/artifacts")
    public Map<String, Object> registerArtifact(@PathVariable String projectId,
                                                @RequestBody Map<String, Object> body) {
        requireProject(projectId);
        String id = UUID.randomUUID().toString();
        Map<String, Object> artifact = Map.of(
                "id", id, "project_id", projectId,
                "logical_path", body.getOrDefault("logical_path", "fixture.json").toString(),
                "kind", body.getOrDefault("kind", "application/json").toString(),
                "content_hash", body.getOrDefault("content_hash", "unknown").toString(),
                "status", "registered", "created_at", Instant.now().toString());
        artifacts.put(id, artifact);
        return artifact;
    }

    @GetMapping("/projects/{projectId}/snapshots")
    public List<Map<String, Object>> snapshots(@PathVariable String projectId) {
        requireProject(projectId);
        return snapshots.values().stream()
                .filter(s -> projectId.equals(s.get("project_id")))
                .toList();
    }

    @PostMapping("/projects/{projectId}/snapshots")
    public Map<String, Object> publishSnapshot(@PathVariable String projectId,
                                               @RequestBody Map<String, Object> body) {
        requireProject(projectId);
        String id = UUID.randomUUID().toString();
        String canonicalDigest = sha256Canonical(body);
        Map<String, Object> snapshot = Map.of(
                "id", id, "project_id", projectId,
                "schema_version", "1.0",
                "canonical_digest", canonicalDigest,
                "coverage_flags", body.getOrDefault("coverage_flags", List.of()).toString(),
                "status", "published", "published_at", Instant.now().toString());
        snapshots.put(id, snapshot);
        return snapshot;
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
        Map<String, Object> approval = Map.of(
                "id", id, "project_id", projectId,
                "actor", body.getOrDefault("actor", "unknown").toString(),
                "subject_kind", "test_plan",
                "subject_digest", body.getOrDefault("subject_digest", "").toString(),
                "outcome", "approved", "timestamp", Instant.now().toString());
        approvals.put(id, approval);
        return approval;
    }

    @GetMapping("/projects/{projectId}/overview")
    public Map<String, Object> overview(@PathVariable String projectId) {
        requireProject(projectId);
        long artifactCount = artifacts.values().stream().filter(a -> projectId.equals(a.get("project_id"))).count();
        long snapshotCount = snapshots.values().stream().filter(s -> projectId.equals(s.get("project_id"))).count();
        return Map.of("project_id", projectId, "artifact_count", artifactCount,
                "snapshot_count", snapshotCount, "finding_count", 1,
                "stale_count", 0, "run_count", 0);
    }

    @GetMapping("/health/live")
    public Map<String, Object> live() {
        return Map.of("status", "live");
    }

    private void requireProject(String projectId) {
        if (!projects.containsKey(projectId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown project");
        }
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
