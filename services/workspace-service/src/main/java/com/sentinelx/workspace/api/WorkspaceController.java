package com.sentinelx.workspace.api;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/v1")
public class WorkspaceController {
    private static final int MAX_DIFF_FACTS = 5_000;
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final boolean localDemo;

    public WorkspaceController(JdbcTemplate jdbc) {
        this(jdbc, false);
    }

    @Autowired
    public WorkspaceController(JdbcTemplate jdbc,
                               @Value("${sentinelx.local-demo:false}") boolean localDemo) {
        this.jdbc = jdbc;
        this.localDemo = localDemo;
        jdbc.update("""
                INSERT INTO projects (id, name, domain, scope, project_role, archived_at, created_at)
                SELECT ?, ?, ?, ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = ?)
                """,
                "demo-project", "Synthetic Automotive Demo", "automotive",
                "TCU to diagnostic ECU", "engineer", null, Instant.now().toString(), "demo-project");
        if (localDemo) {
            jdbc.update("""
                    INSERT INTO project_memberships (project_id, actor_id, role, granted_at)
                    SELECT ?, ?, 'reviewer', ?
                    WHERE NOT EXISTS (
                        SELECT 1 FROM project_memberships
                        WHERE project_id = ? AND actor_id = ?
                    )
                    """,
                    "demo-project", "local-demo-reviewer", Instant.now().toString(),
                    "demo-project", "local-demo-reviewer");
        }
    }

    @GetMapping("/projects")
    public List<Map<String, Object>> projects() {
        return normalizeRows(jdbc.queryForList("""
                SELECT id, name, domain, scope, project_role AS role, archived_at
                FROM projects ORDER BY created_at, id
                """));
    }

    @PostMapping("/projects")
    public Map<String, Object> createProject(@RequestBody Map<String, Object> body) {
        String name = projectText(body, "name", "", 255);
        String domain = projectText(body, "domain", "automotive", 100);
        String scope = projectText(body, "scope", "", 2000);
        if (name.isBlank() || domain.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Project name and domain must not be blank");
        }
        String id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO projects (id, name, domain, scope, project_role, archived_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                id, name, domain, scope, "engineer", null, Instant.now().toString());
        return normalizeMap(jdbc.queryForMap("""
                SELECT id, name, domain, scope, project_role AS role, archived_at FROM projects WHERE id = ?
                """, id));
    }

    @PostMapping("/projects/{projectId}/archive")
    public Map<String, Object> archiveProject(@PathVariable String projectId) {
        requireProject(projectId);
        jdbc.update("""
                UPDATE projects SET archived_at = COALESCE(archived_at, ?) WHERE id = ?
                """, Instant.now().toString(), projectId);
        return normalizeMap(jdbc.queryForMap("""
                SELECT id, name, domain, scope, project_role AS role, archived_at
                FROM projects WHERE id = ?
                """, projectId));
    }

    @GetMapping("/projects/{projectId}/artifacts")
    public List<Map<String, Object>> artifacts(@PathVariable String projectId) {
        requireProject(projectId);
        return normalizeRows(jdbc.queryForList("""
                SELECT id, project_id, logical_path, kind, content_hash, status, created_at,
                       storage_key, byte_size
                FROM artifacts WHERE project_id = ? ORDER BY created_at, id
                """, projectId));
    }

    @PostMapping("/projects/{projectId}/artifacts")
    public Map<String, Object> registerArtifact(@PathVariable String projectId,
                                                @RequestBody Map<String, Object> body) {
        requireActiveProject(projectId);
        String storageKey = value(body, "storage_key", "");
        String storagePrefix = "projects/" + projectId + "/";
        String storedHash = storageKey.startsWith(storagePrefix)
                ? storageKey.substring(storagePrefix.length()) : "";
        String contentHash = value(body, "content_hash", "");
        long byteSize = artifactByteSize(body.get("byte_size"));
        if (!isSha256Hex(storedHash) || !contentHash.equals("sha256:" + storedHash)
                || byteSize < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Artifact must reference a stored project-scoped object and a valid byte size");
        }
        String id = UUID.randomUUID().toString();
        String createdAt = Instant.now().toString();
        jdbc.update("""
                INSERT INTO artifacts (id, project_id, logical_path, kind, content_hash, status, created_at,
                                       storage_key, byte_size)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, value(body, "logical_path", "fixture.json"),
                value(body, "kind", "application/json"), contentHash,
                "registered", createdAt, storageKey, byteSize);
        return normalizeMap(jdbc.queryForMap("""
                SELECT id, project_id, logical_path, kind, content_hash, status, created_at,
                       storage_key, byte_size
                FROM artifacts WHERE id = ?
                """, id));
    }

    @GetMapping("/projects/{projectId}/snapshots")
    public List<Map<String, Object>> snapshots(@PathVariable String projectId) {
        requireProject(projectId);
        return normalizeRows(jdbc.queryForList("""
                SELECT id, project_id, schema_version, canonical_digest, coverage_flags,
                       snapshot_payload, status, published_at
                FROM snapshots WHERE project_id = ? ORDER BY published_at, id
                """, projectId));
    }

    @GetMapping("/projects/{projectId}/snapshots/{snapshotId}")
    public Map<String, Object> snapshot(@PathVariable String projectId, @PathVariable String snapshotId) {
        requireProject(projectId);
        try {
            return normalizeMap(jdbc.queryForMap("""
                    SELECT id, project_id, schema_version, canonical_digest, coverage_flags,
                           snapshot_payload, status, published_at
                    FROM snapshots WHERE project_id = ? AND id = ?
                    """, projectId, snapshotId));
        } catch (org.springframework.dao.EmptyResultDataAccessException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown snapshot");
        }
    }

    @PostMapping("/projects/{projectId}/snapshots")
    public Map<String, Object> publishSnapshot(@PathVariable String projectId,
                                               @RequestBody Map<String, Object> body) {
        requireActiveProject(projectId);
        String id = UUID.randomUUID().toString();
        String canonicalDigest = sha256Canonical(body);
        String snapshotPayload = canonicalJson(body);
        String coverageFlags = body.getOrDefault("coverage_flags", List.of()).toString();
        String publishedAt = Instant.now().toString();
        jdbc.update("""
                INSERT INTO snapshots (id, project_id, schema_version, canonical_digest,
                                       coverage_flags, snapshot_payload, status, published_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, "1.0", canonicalDigest, coverageFlags, snapshotPayload, "published", publishedAt);
        return normalizeMap(jdbc.queryForMap("""
                SELECT id, project_id, schema_version, canonical_digest, coverage_flags,
                       snapshot_payload, status, published_at
                FROM snapshots WHERE id = ?
                """, id));
    }

    @PostMapping("/projects/{projectId}/snapshot-diffs")
    public Map<String, Object> snapshotDiff(@PathVariable String projectId,
                                            @RequestBody Map<String, Object> body) {
        requireProject(projectId);
        String baseSnapshotId = projectText(body, "base_snapshot_id", "", 128);
        String currentSnapshotId = projectText(body, "current_snapshot_id", "", 128);
        if (baseSnapshotId.isBlank() || currentSnapshotId.isBlank()
                || baseSnapshotId.equals(currentSnapshotId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Distinct base_snapshot_id and current_snapshot_id values are required");
        }

        Map<String, Object> base = fetchSnapshot(projectId, baseSnapshotId);
        Map<String, Object> current = fetchSnapshot(projectId, currentSnapshotId);
        TreeMap<String, Map<String, Object>> baseFacts = snapshotFacts(base);
        TreeMap<String, Map<String, Object>> currentFacts = snapshotFacts(current);

        List<Map<String, Object>> added = new ArrayList<>();
        for (Map.Entry<String, Map<String, Object>> entry : currentFacts.entrySet()) {
            if (!baseFacts.containsKey(entry.getKey())) {
                added.add(entry.getValue());
            }
        }
        List<Map<String, Object>> removed = new ArrayList<>();
        for (Map.Entry<String, Map<String, Object>> entry : baseFacts.entrySet()) {
            if (!currentFacts.containsKey(entry.getKey())) {
                removed.add(entry.getValue());
            }
        }

        Map<String, Object> diff = new HashMap<>();
        diff.put("project_id", projectId);
        diff.put("base_snapshot_id", baseSnapshotId);
        diff.put("base_snapshot_digest", base.get("canonical_digest"));
        diff.put("current_snapshot_id", currentSnapshotId);
        diff.put("current_snapshot_digest", current.get("canonical_digest"));
        diff.put("added_facts", added);
        diff.put("removed_facts", removed);
        diff.put("added_count", added.size());
        diff.put("removed_count", removed.size());
        diff.put("test_selection_status", "not_computed");
        diff.put("stale_assessment_status", "not_tracked");
        return diff;
    }

    @PostMapping("/projects/{projectId}/approvals")
    public Map<String, Object> approve(@PathVariable String projectId,
                                       @RequestBody(required = false) Map<String, Object> body,
                                       Authentication authentication) {
        requireActiveProject(projectId);
        String actorId = null;
        if (authentication != null && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getName())) {
            actorId = authentication.getName();
        } else if (localDemo) {
            actorId = "local-demo-reviewer";
        }
        if (actorId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Authenticated reviewer identity is required");
        }
        if (body == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Approval subject, digest, and outcome are required");
        }
        String subjectKind = projectText(body, "subject_kind", "", 80);
        String subjectDigest = projectText(body, "subject_digest", "", 128);
        String outcome = projectText(body, "outcome", "", 40);
        if (subjectKind.isBlank() || !isSha256Digest(subjectDigest)
                || !List.of("approved", "rejected").contains(outcome)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Approval requires a valid subject, SHA-256 digest, and approved/rejected outcome");
        }
        String planDigest = projectText(body, "plan_digest", "", 128);
        String snapshotDigest = projectText(body, "snapshot_digest", "", 128);
        String environmentDigest = projectText(body, "environment_digest", "", 128);
        if (outcome.equals("approved")
                && (!isSha256Digest(planDigest)
                || !isSha256Digest(snapshotDigest)
                || !isSha256Digest(environmentDigest))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Approved test plans require plan, snapshot, and environment SHA-256 digests");
        }
        Long membershipCount = jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_memberships
                WHERE project_id = ? AND actor_id = ? AND role = 'reviewer'
                """, Long.class, projectId, actorId);
        if (membershipCount == null || membershipCount == 0) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "The authenticated identity is not a trusted reviewer for this project");
        }
        String id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO approvals (id, project_id, actor, subject_kind, subject_digest,
                                       plan_digest, snapshot_digest, environment_digest, outcome, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, projectId, actorId, subjectKind, subjectDigest,
                planDigest.isBlank() ? null : planDigest,
                snapshotDigest.isBlank() ? null : snapshotDigest,
                environmentDigest.isBlank() ? null : environmentDigest,
                outcome,
                Instant.now().toString());
        return normalizeMap(jdbc.queryForMap("""
                SELECT id, project_id, actor, subject_kind, subject_digest,
                       plan_digest, snapshot_digest, environment_digest, outcome, created_at
                FROM approvals WHERE id = ?
                """, id));
    }

    @GetMapping("/projects/{projectId}/memberships")
    public List<Map<String, Object>> memberships(@PathVariable String projectId) {
        requireProject(projectId);
        return normalizeRows(jdbc.queryForList("""
                SELECT project_id, actor_id, role, granted_at
                FROM project_memberships WHERE project_id = ? ORDER BY actor_id, role
                """, projectId));
    }

    @PostMapping("/projects/{projectId}/memberships")
    public Map<String, Object> grantMembership(@PathVariable String projectId,
                                                @RequestBody Map<String, Object> body,
                                                Authentication authentication) {
        requireActiveProject(projectId);
        String actorId = projectText(body, "actor_id", "", 255);
        String role = projectText(body, "role", "", 50);
        if (actorId.isBlank() || !List.of("viewer", "engineer", "tester", "reviewer", "admin")
                .contains(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Membership requires a valid actor ID and supported role");
        }
        boolean hasAdminAuthority = authentication != null
                && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        if (!localDemo && !hasAdminAuthority) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only an authenticated administrator may grant project membership");
        }
        int updated = jdbc.update("""
                UPDATE project_memberships SET role = ?, granted_at = ?
                WHERE project_id = ? AND actor_id = ?
                """, role, Instant.now().toString(), projectId, actorId);
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO project_memberships (project_id, actor_id, role, granted_at)
                    VALUES (?, ?, ?, ?)
                    """, projectId, actorId, role, Instant.now().toString());
        }
        return normalizeMap(jdbc.queryForMap("""
                SELECT project_id, actor_id, role, granted_at
                FROM project_memberships WHERE project_id = ? AND actor_id = ?
                """, projectId, actorId));
    }

    @GetMapping("/projects/{projectId}/approvals")
    public List<Map<String, Object>> approvals(@PathVariable String projectId) {
        requireProject(projectId);
        return normalizeRows(jdbc.queryForList("""
                SELECT id, project_id, actor, subject_kind, subject_digest,
                       plan_digest, snapshot_digest, environment_digest, outcome, created_at
                FROM approvals WHERE project_id = ? ORDER BY created_at, id
                """, projectId));
    }

    @GetMapping("/projects/{projectId}/approvals/{subjectDigest}")
    public Map<String, Object> approval(@PathVariable String projectId,
                                        @PathVariable String subjectDigest) {
        requireProject(projectId);
        if (!isSha256Digest(subjectDigest)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Approval subject digest must be SHA-256");
        }
        try {
            return normalizeMap(jdbc.queryForMap("""
                    SELECT id, project_id, actor, subject_kind, subject_digest,
                           plan_digest, snapshot_digest, environment_digest, outcome, created_at
                    FROM approvals WHERE project_id = ? AND subject_digest = ? AND outcome = 'approved'
                    ORDER BY created_at DESC LIMIT 1
                    """, projectId, subjectDigest));
        } catch (org.springframework.dao.EmptyResultDataAccessException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Approved test plan not found");
        }
    }

    @GetMapping("/projects/{projectId}/overview")
    public Map<String, Object> overview(@PathVariable String projectId) {
        requireProject(projectId);
        long artifactCount = count("artifacts", projectId);
        long snapshotCount = count("snapshots", projectId);
        Map<String, Object> overview = new HashMap<>();
        overview.put("project_id", projectId);
        overview.put("artifact_count", artifactCount);
        overview.put("snapshot_count", snapshotCount);
        overview.put("finding_count", null);
        overview.put("stale_count", null);
        overview.put("run_count", null);
        overview.put("coverage_flags", List.of(
                "finding_count_unavailable", "stale_count_unavailable", "run_count_unavailable"));
        return overview;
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

    private void requireActiveProject(String projectId) {
        requireProject(projectId);
        Long count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM projects WHERE id = ? AND archived_at IS NULL
                """, Long.class, projectId);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.GONE, "Project is archived");
        }
    }

    private Map<String, Object> fetchSnapshot(String projectId, String snapshotId) {
        try {
            return normalizeMap(jdbc.queryForMap("""
                    SELECT id, project_id, canonical_digest, snapshot_payload
                    FROM snapshots WHERE project_id = ? AND id = ?
                    """, projectId, snapshotId));
        } catch (org.springframework.dao.EmptyResultDataAccessException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown project snapshot");
        }
    }

    private TreeMap<String, Map<String, Object>> snapshotFacts(Map<String, Object> snapshot) {
        Object parsed;
        try {
            parsed = objectMapper.readValue(snapshot.get("snapshot_payload").toString(), Object.class);
        } catch (JacksonException exception) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot payload is not valid JSON", exception);
        }
        if (!(parsed instanceof Map<?, ?> payload) || !(payload.get("facts") instanceof List<?> facts)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot payload must contain a facts array");
        }
        Map<String, Object> typedPayload = new TreeMap<>();
        for (Map.Entry<?, ?> entry : payload.entrySet()) {
            if (!(entry.getKey() instanceof String key)) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Snapshot payload keys must be strings");
            }
            typedPayload.put(key, entry.getValue());
        }
        if (!sha256Canonical(typedPayload).equals(snapshot.get("canonical_digest"))) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot payload does not match its canonical digest");
        }
        if (facts.size() > MAX_DIFF_FACTS) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Snapshot exceeds the semantic diff fact limit");
        }

        TreeMap<String, Map<String, Object>> indexedFacts = new TreeMap<>();
        for (Object fact : facts) {
            if (!(fact instanceof Map<?, ?> rawFact)) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Snapshot facts must be JSON objects");
            }
            Map<String, Object> typedFact = new TreeMap<>();
            for (Map.Entry<?, ?> entry : rawFact.entrySet()) {
                if (!(entry.getKey() instanceof String key)) {
                    throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                            "Snapshot fact keys must be strings");
                }
                typedFact.put(key, entry.getValue());
            }
            indexedFacts.put(canonicalJson(typedFact), typedFact);
        }
        return indexedFacts;
    }

    private static String value(Map<String, Object> body, String key, String fallback) {
        Object value = body.get(key);
        return value == null ? fallback : value.toString();
    }

    private static String projectText(Map<String, Object> body, String key, String fallback, int maxLength) {
        Object value = body.get(key);
        if (value == null) {
            return fallback;
        }
        if (!(value instanceof String text)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Project " + key + " must be a string");
        }
        String normalized = text.trim();
        if (normalized.length() > maxLength) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Project " + key + " exceeds its maximum length");
        }
        return normalized;
    }

    private static long artifactByteSize(Object value) {
        if (!(value instanceof Number number)) {
            return -1;
        }
        try {
            long byteSize = new BigDecimal(number.toString()).longValueExact();
            return byteSize > 0 && byteSize <= 1_000_000 ? byteSize : -1;
        } catch (NumberFormatException | ArithmeticException exception) {
            return -1;
        }
    }

    static String sha256Canonical(Map<String, Object> body) {
        String canonical = canonicalJson(body);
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

    private static String canonicalJson(Object value) {
        if (value == null) {
            return "null";
        }
        if (value instanceof String text) {
            return quoteJson(text);
        }
        if (value instanceof Boolean || value instanceof Number) {
            return value.toString();
        }
        if (value instanceof List<?> items) {
            return items.stream()
                    .map(WorkspaceController::canonicalJson)
                    .reduce((left, right) -> left + "," + right)
                    .map(itemsJson -> "[" + itemsJson + "]")
                    .orElse("[]");
        }
        if (value instanceof Map<?, ?> values) {
            Map<String, Object> sorted = new TreeMap<>();
            for (Map.Entry<?, ?> entry : values.entrySet()) {
                if (!(entry.getKey() instanceof String key)) {
                    throw new IllegalArgumentException("Snapshot object keys must be strings");
                }
                sorted.put(key, entry.getValue());
            }
            return sorted.entrySet().stream()
                    .map(entry -> quoteJson(entry.getKey()) + ":" + canonicalJson(entry.getValue()))
                    .reduce((left, right) -> left + "," + right)
                    .map(objectJson -> "{" + objectJson + "}")
                    .orElse("{}");
        }
        throw new IllegalArgumentException("Unsupported snapshot value type");
    }

    private static String quoteJson(String value) {
        StringBuilder escaped = new StringBuilder(value.length() + 2).append('"');
        for (char character : value.toCharArray()) {
            switch (character) {
                case '"' -> escaped.append("\\\"");
                case '\\' -> escaped.append("\\\\");
                case '\b' -> escaped.append("\\b");
                case '\f' -> escaped.append("\\f");
                case '\n' -> escaped.append("\\n");
                case '\r' -> escaped.append("\\r");
                case '\t' -> escaped.append("\\t");
                default -> {
                    if (character < 0x20) {
                        escaped.append("\\u");
                        String hex = Integer.toHexString(character);
                        escaped.append("0".repeat(4 - hex.length())).append(hex);
                    } else {
                        escaped.append(character);
                    }
                }
            }
        }
        return escaped.append('"').toString();
    }

    private static boolean isSha256Hex(String value) {
        if (value.length() != 64) {
            return false;
        }
        return value.chars().allMatch(character ->
                character >= '0' && character <= '9' || character >= 'a' && character <= 'f');
    }

    private static boolean isSha256Digest(String value) {
        return value.startsWith("sha256:")
                && isSha256Hex(value.substring("sha256".length() + 1));
    }

    private static List<Map<String, Object>> normalizeRows(List<Map<String, Object>> rows) {
        return rows.stream().map(WorkspaceController::normalizeMap).toList();
    }

    private static Map<String, Object> normalizeMap(Map<String, Object> row) {
        Map<String, Object> normalized = new HashMap<>();
        row.forEach((key, value) -> normalized.put(key.toLowerCase(java.util.Locale.ROOT), value));
        return normalized;
    }
}
