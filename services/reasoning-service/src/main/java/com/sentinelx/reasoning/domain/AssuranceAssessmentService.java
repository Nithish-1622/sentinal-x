package com.sentinelx.reasoning.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;
import java.util.HexFormat;
import java.util.regex.Pattern;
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
        var result = engine.analyze(projectId, snapshotId, snapshot.canonicalDigest(), facts);
        repository.save(result);
        return result;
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
}
