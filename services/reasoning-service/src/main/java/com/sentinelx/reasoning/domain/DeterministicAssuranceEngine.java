package com.sentinelx.reasoning.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public final class DeterministicAssuranceEngine {
    private static final String RULE_ID = "AUTO-DIAG-001";
    private static final String RULE_VERSION = "1.0";
    private static final int MAX_PATHS = 100;
    private static final int MAX_PATH_LENGTH = 32;
    private static final int MAX_EXPANSIONS = 10_000;
    private final List<String> knowledgeEntryIds;

    public DeterministicAssuranceEngine(KnowledgeCatalog knowledgeCatalog) {
        knowledgeEntryIds = knowledgeCatalog.entryIdsForRule(RULE_ID);
        if (knowledgeEntryIds.isEmpty()) {
            throw new IllegalStateException("No offline knowledge entry is mapped to " + RULE_ID);
        }
    }

    public Result analyze(String projectId, String snapshotId, String snapshotDigest, List<Fact> facts) {
        return analyze(projectId, snapshotId, snapshotDigest, facts, Map.of());
    }

    public Result analyze(
            String projectId,
            String snapshotId,
            String snapshotDigest,
            List<Fact> facts,
            Map<String, TruthState> authorizationOverrides) {
        Set<String> components = new HashSet<>();
        Map<String, Set<String>> zoneValues = new TreeMap<>();
        Map<Edge, List<Fact>> edges = new TreeMap<>(Comparator
                .comparing(Edge::from).thenComparing(Edge::to));
        List<String> diagnostics = new ArrayList<>();

        for (Fact fact : facts) {
            if (fact == null || blank(fact.predicate()) || blank(fact.subject())) {
                diagnostics.add("INVALID_FACT");
                continue;
            }
            if (fact.predicate().equals("component_present")
                    && "E3".equals(fact.evidenceLevel())
                    && "static".equals(fact.assertionKind())) {
                components.add(fact.subject());
            } else if (fact.predicate().equals("trust_zone")
                    && "E3".equals(fact.evidenceLevel())
                    && "static".equals(fact.assertionKind())
                    && !blank(fact.object())) {
                zoneValues.computeIfAbsent(fact.subject(), ignored -> new HashSet<>()).add(fact.object());
            } else if (fact.predicate().equals("communicates_with") && !blank(fact.object())) {
                if ("E3".equals(fact.evidenceLevel()) && "static".equals(fact.assertionKind())) {
                    edges.computeIfAbsent(new Edge(fact.subject(), fact.object()), ignored -> new ArrayList<>())
                            .add(fact);
                } else {
                    diagnostics.add("NON_STATIC_CONNECTION_IGNORED:" + fact.subject() + "->" + fact.object());
                }
            }
        }

        Map<String, String> trustZones = new TreeMap<>();
        zoneValues.forEach((node, values) -> {
            if (values.size() == 1) {
                trustZones.put(node, values.iterator().next());
            } else {
                diagnostics.add("CONFLICTING_TRUST_ZONE:" + node);
            }
        });

        Map<String, List<String>> adjacency = new TreeMap<>();
        edges.keySet().forEach(edge -> {
            if (components.contains(edge.from()) && components.contains(edge.to())) {
                adjacency.computeIfAbsent(edge.from(), ignored -> new ArrayList<>()).add(edge.to());
            } else {
                diagnostics.add("DANGLING_CONNECTION:" + edge.from() + "->" + edge.to());
            }
        });
        adjacency.values().forEach(neighbors -> neighbors.sort(String::compareTo));

        List<String> sources = trustZones.entrySet().stream()
                .filter(entry -> entry.getValue().equalsIgnoreCase("external_connected")
                        || entry.getValue().equalsIgnoreCase("external"))
                .map(Map.Entry::getKey)
                .toList();
        Set<String> targets = trustZones.entrySet().stream()
                .filter(entry -> entry.getValue().equalsIgnoreCase("diagnostic"))
                .map(Map.Entry::getKey)
                .collect(java.util.stream.Collectors.toCollection(java.util.TreeSet::new));

        List<Route> routes = new ArrayList<>();
        SearchState search = new SearchState();
        for (String source : sources) {
            if (search.truncated) {
                break;
            }
            List<String> path = new ArrayList<>();
            path.add(source);
            enumerate(source, targets, adjacency, path, new HashSet<>(Set.of(source)), routes, search);
        }

        List<PathResult> paths = new ArrayList<>();
        List<Finding> findings = new ArrayList<>();
        List<Obligation> obligations = new ArrayList<>();
        List<Derivation> derivations = new ArrayList<>();
        for (Route route : routes) {
            String target = route.nodes().getLast();
            TruthState authorization = authorizationState(target, facts, authorizationOverrides);
            String pathId = "AP-" + shortDigest(snapshotDigest + "|" + String.join("->", route.nodes()));
            List<String> evidence = routeEvidence(route.nodes(), facts);
            String pathStatus = switch (authorization) {
                case SATISFIED -> "blocked";
                case UNSATISFIED -> "supported";
                case UNKNOWN -> "conditional";
            };
            paths.add(new PathResult(
                    pathId,
                    "External access to diagnostic operations",
                    pathStatus,
                    route.nodes(),
                    evidence,
                    List.of(
                            new Prerequisite("route_reachable", TruthState.SATISFIED.name()),
                            new Prerequisite("authorization_enforced", authorization.name())),
                    !search.truncated));
            derivations.add(new Derivation(
                    RULE_ID,
                    RULE_VERSION,
                    pathStatus.toUpperCase(),
                    route.nodes(),
                    evidence,
                    authorization.name()));
            if (authorization != TruthState.SATISFIED) {
                String findingId = "F-" + shortDigest(snapshotDigest + "|" + pathId);
                findings.add(new Finding(
                        findingId,
                        pathId,
                        "potential_threat",
                        "under_investigation",
                        "current",
                        "Potential unauthorized diagnostic access",
                        target,
                        "UNKNOWN",
                        evidence,
                        List.of("Static or dynamic implementation evidence for authorization_enforced"),
                        List.of(RULE_ID),
                        knowledgeEntryIds,
                        "low"));
                obligations.add(new Obligation(
                        "OB-" + shortDigest(snapshotDigest + "|" + findingId),
                        findingId,
                        "Protected diagnostic operations require authorization",
                        "unauthorized request rejected",
                        "authorized request succeeds",
                        "pending_review",
                        evidence));
            }
        }

        List<String> coverageFlags = new ArrayList<>();
        if (sources.isEmpty()) {
            coverageFlags.add("no_external_entry_zone");
        }
        if (targets.isEmpty()) {
            coverageFlags.add("no_diagnostic_zone");
        }
        if (routes.isEmpty()) {
            coverageFlags.add("no_external_to_diagnostic_route_found");
        }
        if (search.truncated) {
            coverageFlags.add("bounded_search_truncated");
        }
        return new Result(
                UUID.randomUUID().toString(),
                projectId,
                snapshotId,
                snapshotDigest,
                RULE_VERSION,
                paths,
                findings,
                obligations,
                derivations,
                diagnostics.stream().distinct().sorted().toList(),
                coverageFlags,
                !search.truncated);
    }

    private static void enumerate(
            String node,
            Set<String> targets,
            Map<String, List<String>> adjacency,
            List<String> path,
            Set<String> visited,
            List<Route> routes,
            SearchState search) {
        if (targets.contains(node) && path.size() > 1) {
            if (routes.size() >= MAX_PATHS) {
                search.truncated = true;
                return;
            }
            routes.add(new Route(List.copyOf(path)));
            return;
        }
        if (path.size() >= MAX_PATH_LENGTH) {
            if (adjacency.containsKey(node)) {
                search.truncated = true;
            }
            return;
        }
        for (String neighbor : adjacency.getOrDefault(node, List.of())) {
            search.expansions++;
            if (search.expansions > MAX_EXPANSIONS) {
                search.truncated = true;
                return;
            }
            if (visited.add(neighbor)) {
                path.add(neighbor);
                enumerate(neighbor, targets, adjacency, path, visited, routes, search);
                path.removeLast();
                visited.remove(neighbor);
                if (search.truncated) {
                    return;
                }
            }
        }
    }

    private static TruthState authorizationState(
            String target, List<Fact> facts, Map<String, TruthState> authorizationOverrides) {
        if (authorizationOverrides.containsKey(target)) {
            return authorizationOverrides.get(target);
        }
        Set<TruthState> evidenceStates = new LinkedHashSet<>();
        for (Fact fact : facts) {
            if (fact == null || blank(fact.predicate()) || blank(fact.subject())) {
                continue;
            }
            if (fact.predicate().equals("authorization_enforced")
                    && fact.subject().equals(target)
                    && "E3".equals(fact.evidenceLevel())
                    && "static".equals(fact.assertionKind())) {
                evidenceStates.add(TruthState.parse(fact.truthState()));
            }
        }
        return evidenceStates.size() == 1
                ? evidenceStates.iterator().next()
                : TruthState.UNKNOWN;
    }

    private static List<String> routeEvidence(List<String> nodes, List<Fact> facts) {
        Set<String> nodeSet = Set.copyOf(nodes);
        Set<Edge> routeEdges = new HashSet<>();
        for (int index = 1; index < nodes.size(); index++) {
            routeEdges.add(new Edge(nodes.get(index - 1), nodes.get(index)));
        }
        LinkedHashSet<String> locators = new LinkedHashSet<>();
        for (Fact fact : facts) {
            if (fact == null || blank(fact.locator())
                    || blank(fact.predicate()) || blank(fact.subject())) {
                continue;
            }
            if (nodeSet.contains(fact.subject())
                    && (fact.predicate().equals("authorization_enforced")
                    || ("E3".equals(fact.evidenceLevel()) && "static".equals(fact.assertionKind())
                    && (fact.predicate().equals("component_present")
                    || fact.predicate().equals("trust_zone"))))) {
                locators.add(fact.locator());
            } else if (fact.predicate().equals("communicates_with")
                    && "E3".equals(fact.evidenceLevel())
                    && "static".equals(fact.assertionKind())
                    && routeEdges.contains(new Edge(fact.subject(), fact.object()))) {
                locators.add(fact.locator());
            }
        }
        return List.copyOf(locators);
    }

    private static String shortDigest(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (int index = 0; index < 6; index++) {
                hex.append(String.format("%02x", digest[index]));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private record Edge(String from, String to) { }
    private record Route(List<String> nodes) { }
    private static final class SearchState {
        private int expansions;
        private boolean truncated;
    }

    public record Fact(
            String predicate,
            String subject,
            String object,
            String locator,
            String evidenceLevel,
            String assertionKind,
            String declaredValue,
            String truthState) { }

    public record Prerequisite(String predicate, String state) { }
    public record PathResult(
            String id,
            String goal,
            String status,
            List<String> nodes,
            List<String> evidence,
            List<Prerequisite> prerequisites,
            boolean searchComplete) { }
    public record Finding(
            String id,
            String attackPathId,
            String classification,
            String disposition,
            String freshness,
            String title,
            String target,
            String riskState,
            List<String> evidence,
            List<String> missingEvidence,
            List<String> ruleIds,
            List<String> knowledgeEntryIds,
            String confidence) { }
    public record Obligation(
            String id,
            String findingId,
            String intendedProperty,
            String adversarialOracle,
            String benignOracle,
            String status,
            List<String> evidence) { }
    public record Derivation(
            String ruleId,
            String ruleVersion,
            String outcome,
            List<String> nodes,
            List<String> inputLocators,
            String authorizationState) { }
    public record Result(
            String id,
            String projectId,
            String snapshotId,
            String snapshotDigest,
            String ruleSetVersion,
            List<PathResult> paths,
            List<Finding> findings,
            List<Obligation> obligations,
            List<Derivation> derivations,
            List<String> diagnostics,
            List<String> coverageFlags,
            boolean searchComplete) { }
}
