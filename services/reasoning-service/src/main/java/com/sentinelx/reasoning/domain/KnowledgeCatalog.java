package com.sentinelx.reasoning.domain;

import java.io.IOException;
import java.net.URI;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
public final class KnowledgeCatalog {
    private static final String RESOURCE = "classpath:knowledge/automotive-diagnostics-v1.json";
    private static final Pattern VERSION = Pattern.compile("[0-9]+\\.[0-9]+\\.[0-9]+");
    private final KnowledgePack pack;

    public KnowledgeCatalog(ObjectMapper objectMapper, ResourceLoader resourceLoader) {
        try (var input = resourceLoader.getResource(RESOURCE).getInputStream()) {
            pack = objectMapper.readValue(input, KnowledgePack.class);
        } catch (IOException exception) {
            throw new IllegalStateException("Unable to load the offline knowledge pack", exception);
        }
        validate(pack);
    }

    public List<KnowledgePack> packs() {
        return List.of(pack);
    }

    public KnowledgePack pack(String packId) {
        if (!pack.packId().equals(packId)) {
            throw new IllegalArgumentException("Unknown knowledge pack");
        }
        return pack;
    }

    public List<String> entryIdsForRule(String ruleId) {
        return pack.entries().stream()
                .filter(entry -> entry.ruleIds().contains(ruleId))
                .map(KnowledgeEntry::entryId)
                .toList();
    }

    private static void validate(KnowledgePack pack) {
        if (pack.packId() == null || pack.packId().isBlank()
                || pack.version() == null || !VERSION.matcher(pack.version()).matches()
                || pack.title() == null || pack.title().isBlank()
                || pack.coverage() == null || pack.coverage().isBlank()
                || pack.sourcePolicy() == null || pack.sourcePolicy().isBlank()
                || pack.sources().isEmpty() || pack.entries().isEmpty()
                || pack.entries().size() > 256 || pack.sources().size() > 256) {
            throw new IllegalStateException("Offline knowledge pack metadata is incomplete or outside bounds");
        }

        Set<String> sourceIds = new HashSet<>();
        for (KnowledgeSource source : pack.sources()) {
            if (source.sourceId() == null || source.sourceId().isBlank()
                    || !sourceIds.add(source.sourceId())
                    || source.taxonomy() == null || source.taxonomy().isBlank()
                    || source.title() == null || source.title().isBlank()
                    || source.revision() == null || source.revision().isBlank()
                    || source.licenseNote() == null || source.licenseNote().isBlank()
                    || !isHttps(source.uri()) || !isHttps(source.termsUri())) {
                throw new IllegalStateException("Offline knowledge source metadata is invalid");
            }
        }

        Set<String> entryIds = new HashSet<>();
        for (KnowledgeEntry entry : pack.entries()) {
            if (entry.entryId() == null || entry.entryId().isBlank()
                    || !entryIds.add(entry.entryId())
                    || entry.kind() == null || entry.kind().isBlank()
                    || entry.title() == null || entry.title().isBlank()
                    || entry.summary() == null || entry.summary().isBlank()
                    || entry.applicability().isEmpty()
                    || entry.ruleIds().isEmpty()
                    || entry.ruleIds().stream().anyMatch(ruleId -> ruleId == null || ruleId.isBlank())
                    || new HashSet<>(entry.ruleIds()).size() != entry.ruleIds().size()
                    || entry.taxonomyRefs().isEmpty()
                    || entry.mitigationRefs().isEmpty()
                    || entry.mitigationPattern() == null || entry.mitigationPattern().isBlank()
                    || entry.evidenceLimit() == null || entry.evidenceLimit().isBlank()
                    || !sourceIds.containsAll(entry.taxonomyRefs())
                    || !sourceIds.containsAll(entry.mitigationRefs())) {
                throw new IllegalStateException("Offline knowledge entry metadata or references are invalid");
            }
        }
    }

    private static boolean isHttps(String value) {
        if (value == null || value.isBlank()) {
            return false;
        }
        try {
            URI uri = URI.create(value);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    public record KnowledgePack(
            String packId,
            String version,
            String title,
            String coverage,
            String sourcePolicy,
            List<KnowledgeSource> sources,
            List<KnowledgeEntry> entries) {
        public KnowledgePack {
            sources = List.copyOf(sources);
            entries = List.copyOf(entries);
        }
    }

    public record KnowledgeSource(
            String sourceId,
            String taxonomy,
            String title,
            String uri,
            String revision,
            String termsUri,
            String licenseNote) { }

    public record KnowledgeEntry(
            String entryId,
            String kind,
            String title,
            String summary,
            List<String> applicability,
            List<String> ruleIds,
            List<String> taxonomyRefs,
            List<String> mitigationRefs,
            String mitigationPattern,
            String evidenceLimit) {
        public KnowledgeEntry {
            applicability = List.copyOf(applicability);
            ruleIds = List.copyOf(ruleIds);
            taxonomyRefs = List.copyOf(taxonomyRefs);
            mitigationRefs = List.copyOf(mitigationRefs);
        }
    }
}
