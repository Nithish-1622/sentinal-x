import { useEffect, useState, type FormEvent } from "react";
import { Activity, FileSearch, ShieldAlert, TestTube2 } from "lucide-react";

async function postJson<T>(url: string, body: object): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json() as Promise<T>;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json() as Promise<T>;
}

function uploadArtifact(
  file: File,
  projectId: string,
  onProgress: (percentage: number) => void,
): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/artifact/extractions");
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.setRequestHeader("X-Project-Id", projectId);
    request.setRequestHeader("X-Logical-Path", file.name);
    const lowerName = file.name.toLowerCase();
    const artifactKind = lowerName.endsWith(".yaml") || lowerName.endsWith(".yml")
      ? "application/yaml"
      : lowerName.endsWith(".md") || lowerName.endsWith(".markdown")
        ? "text/markdown"
        : lowerName.endsWith(".c") || lowerName.endsWith(".h")
          ? "text/x-c"
          : lowerName.endsWith(".cpp") || lowerName.endsWith(".hpp") || lowerName.endsWith(".cc")
            ? "text/x-c++"
            : lowerName.endsWith(".arxml")
              ? "application/vnd.autosar.arxml"
              : "application/json";
    request.setRequestHeader("X-Artifact-Kind", artifactKind);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.floor((event.loaded / event.total) * 100)));
      }
    });
    request.addEventListener("load", () => resolve({
      ok: request.status >= 200 && request.status < 300,
      status: request.status,
      json: async () => JSON.parse(request.responseText) as unknown,
    }));
    request.addEventListener("error", () => reject(new Error("Artifact upload failed due to a network error.")));
    request.addEventListener("abort", () => reject(new Error("Artifact upload was cancelled.")));
    request.send(file);
  });
}

type RunResult = {
  run_id: string;
  adversarial_oracle: string;
  benign_oracle: string;
  overall: string;
  environment_profile: string;
  execution_kind: string;
  approval_verification: string;
  trace: Array<{
    sequence: number;
    case_id: string;
    policy: string;
    decision: string;
  }>;
};

type Project = {
  id: string;
  name: string;
  domain: string;
  scope: string;
  role?: string;
  archived_at?: string | null;
};

type KnowledgePack = {
  pack_id: string;
  version: string;
  title: string;
  coverage: string;
  source_policy: string;
  sources: Array<{
    source_id: string;
    taxonomy: string;
    title: string;
    uri: string;
    revision: string;
    terms_uri: string;
    license_note: string;
  }>;
  entries: Array<{
    entry_id: string;
    kind: string;
    title: string;
    summary: string;
    applicability: string[];
    rule_ids: string[];
    taxonomy_refs: string[];
    mitigation_refs: string[];
    mitigation_pattern: string;
    evidence_limit: string;
  }>;
};

type ExtractedFact = {
  predicate: string;
  subject: string;
  object: string | null;
  locator: string;
  evidence_level: string;
  assertion_kind: string;
  declared_value?: string;
  truth_state?: string;
};

type ArchitectureNode = {
  fact: ExtractedFact;
  zone?: string;
  x: number;
  y: number;
};

type ExtractionResult = {
  status: string;
  logical_path: string;
  content_hash: string;
  storage_key: string;
  byte_size: number;
  diagnostics: string[];
  facts: ExtractedFact[];
};

type SourceArtifact = {
  logical_path: string;
  content_hash: string;
  byte_size: number;
};

type RevisionProposal = {
  proposal_id: string;
  status: "draft";
  approval_status: "pending_review";
  parse_status: "passed";
  build_status: "not_run";
  logical_path: string;
  base_content_hash: string;
  revision_content_hash: string;
  storage_key: string;
  manifest_storage_key: string;
  byte_size: number;
  changed_paths: string[];
  changed_paths_truncated: boolean;
  proposed_facts: ExtractedFact[];
};

type SnapshotResult = {
  id: string;
  schema_version: string;
  canonical_digest: string;
};

type StoredSnapshot = {
  id: string;
  project_id: string;
  schema_version: string;
  canonical_digest: string;
  snapshot_payload: string;
  status: string;
  published_at: string;
};

type SnapshotDiff = {
  project_id: string;
  base_snapshot_id: string;
  base_snapshot_digest: string;
  current_snapshot_id: string;
  current_snapshot_digest: string;
  added_facts: ExtractedFact[];
  removed_facts: ExtractedFact[];
  added_count: number;
  removed_count: number;
  test_selection_status: "not_computed";
  stale_assessment_status: "not_tracked";
};

type ChangeImpact = {
  project_id: string;
  base_snapshot_id: string;
  base_snapshot_digest: string;
  current_snapshot_id: string;
  current_snapshot_digest: string;
  before_paths: Array<{ id: string; status: string }>;
  after_paths: Array<{ id: string; status: string }>;
  before_findings: Array<{ id: string; target: string }>;
  after_findings: Array<{ id: string; target: string }>;
  assessment_freshness_status: "unchanged" | "no_prior_assessments" | "stale";
  stale_assessments: Array<{
    assessment_id: string;
    snapshot_id: string;
    snapshot_digest: string;
    status: "current" | "stale";
    superseded_by_snapshot_id: string | null;
    superseded_by_snapshot_digest: string | null;
    detected_at: string | null;
  }>;
  test_plan: {
    status: "planned_not_run";
    full_fallback_required: true;
    selected_case_ids: string[];
    skipped_case_ids: string[];
    selection_reason: string;
  };
};

type SnapshotPayload = {
  source_artifact_hash: string;
  facts: ExtractedFact[];
  coverage_flags: string[];
  source_artifacts?: SourceArtifact[];
};

type ImportedSnapshot = {
  schema_version: string;
  project_id: string;
  snapshot_id: string;
  canonical_digest: string;
  published_at: string;
  payload: SnapshotPayload;
};

const extractedFactFields = new Set([
  "predicate",
  "subject",
  "object",
  "locator",
  "evidence_level",
  "assertion_kind",
  "declared_value",
  "truth_state",
]);
const snapshotPayloadFields = new Set([
  "source_artifact_hash",
  "facts",
  "coverage_flags",
  "source_artifacts",
]);
const importedSnapshotFields = new Set([
  "schema_version",
  "project_id",
  "snapshot_id",
  "canonical_digest",
  "published_at",
  "payload",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isKnowledgePack(value: unknown): value is KnowledgePack {
  return isRecord(value)
    && typeof value.pack_id === "string"
    && typeof value.version === "string"
    && typeof value.title === "string"
    && typeof value.coverage === "string"
    && typeof value.source_policy === "string"
    && Array.isArray(value.sources)
    && value.sources.every((source) => isRecord(source)
      && typeof source.source_id === "string"
      && typeof source.taxonomy === "string"
      && typeof source.title === "string"
      && typeof source.uri === "string"
      && source.uri.startsWith("https://")
      && typeof source.revision === "string"
      && typeof source.terms_uri === "string"
      && source.terms_uri.startsWith("https://")
      && typeof source.license_note === "string")
    && Array.isArray(value.entries)
    && value.entries.every((entry) => isRecord(entry)
      && typeof entry.entry_id === "string"
      && typeof entry.kind === "string"
      && typeof entry.title === "string"
      && typeof entry.summary === "string"
      && Array.isArray(entry.applicability)
      && entry.applicability.every((item) => typeof item === "string")
      && Array.isArray(entry.taxonomy_refs)
      && entry.taxonomy_refs.every((item) => typeof item === "string")
      && Array.isArray(entry.mitigation_refs)
      && entry.mitigation_refs.every((item) => typeof item === "string")
      && typeof entry.mitigation_pattern === "string"
      && typeof entry.evidence_limit === "string");
}

function isAiCapabilities(value: unknown): value is AiCapabilities {
  if (!isRecord(value)
      || (value.provider_mode !== "fixture" && value.provider_mode !== "openai")
      || typeof value.live_provider !== "boolean"
      || typeof value.external_egress_enabled !== "boolean"
      || typeof value.external_consent_required !== "boolean"
      || typeof value.model !== "string"
      || !value.model
      || typeof value.label !== "string"
      || !value.label) {
    return false;
  }
  return value.provider_mode === "fixture"
    ? !value.live_provider && !value.external_egress_enabled && !value.external_consent_required
    : value.live_provider && value.external_egress_enabled && value.external_consent_required;
}

function isThreatProposalResponse(value: unknown): value is ThreatProposalResponse {
  return isRecord(value)
    && typeof value.id === "string"
    && (value.provider_mode === "fixture" || value.provider_mode === "openai")
    && typeof value.model === "string"
    && value.model.length > 0
    && typeof value.prompt_version === "string"
    && value.prompt_version.length > 0
    && value.kind === "threat"
    && value.authoritative === false
    && value.review_required === true
    && isRecord(value.proposal)
    && typeof value.proposal.title === "string"
    && typeof value.proposal.target === "string"
    && Array.isArray(value.proposal.missing_evidence)
    && value.proposal.missing_evidence.length <= 16
    && value.proposal.missing_evidence.every((item) => typeof item === "string");
}

function isWhatIfPath(value: unknown): value is WhatIfPath {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.goal === "string"
    && (value.status === "blocked" || value.status === "supported" || value.status === "conditional")
    && Array.isArray(value.nodes)
    && value.nodes.every((node) => typeof node === "string");
}

function isWhatIfResponse(value: unknown): value is WhatIfResponse {
  return isRecord(value)
    && typeof value.project_id === "string"
    && typeof value.snapshot_id === "string"
    && typeof value.snapshot_digest === "string"
    && value.counterfactual_only === true
    && Array.isArray(value.assumptions)
    && value.assumptions.every((item) => typeof item === "string")
    && Array.isArray(value.before)
    && value.before.every(isWhatIfPath)
    && Array.isArray(value.after)
    && value.after.every(isWhatIfPath)
    && Array.isArray(value.limitations)
    && value.limitations.every((item) => typeof item === "string");
}

function isExtractedFact(value: unknown): value is ExtractedFact {
  return isRecord(value)
    && Object.keys(value).every((key) => extractedFactFields.has(key))
    && typeof value.predicate === "string"
    && typeof value.subject === "string"
    && (typeof value.object === "string" || value.object === null)
    && typeof value.locator === "string"
    && typeof value.evidence_level === "string"
    && typeof value.assertion_kind === "string"
    && (value.declared_value === undefined || typeof value.declared_value === "string")
    && (value.truth_state === undefined || typeof value.truth_state === "string");
}

function isSourceArtifact(value: unknown): value is SourceArtifact {
  return isRecord(value)
    && Object.keys(value).every((key) => ["logical_path", "content_hash", "byte_size"].includes(key))
    && typeof value.logical_path === "string"
    && value.logical_path.length > 0
    && value.logical_path.length <= 255
    && typeof value.content_hash === "string"
    && /^sha256:[a-f0-9]{64}$/.test(value.content_hash)
    && typeof value.byte_size === "number"
    && Number.isInteger(value.byte_size)
    && value.byte_size > 0
    && value.byte_size <= 1_000_000;
}

function isExtractionResult(value: unknown): value is ExtractionResult {
  return isRecord(value)
    && (value.status === "completed" || value.status === "failed")
    && typeof value.logical_path === "string"
    && value.logical_path.length > 0
    && typeof value.content_hash === "string"
    && /^[a-f0-9]{64}$/.test(value.content_hash)
    && typeof value.storage_key === "string"
    && value.storage_key.length > 0
    && typeof value.byte_size === "number"
    && Number.isInteger(value.byte_size)
    && value.byte_size > 0
    && value.byte_size <= 1_000_000
    && Array.isArray(value.diagnostics)
    && value.diagnostics.every((item) => typeof item === "string")
    && Array.isArray(value.facts)
    && value.facts.every(isExtractedFact);
}

function isStoredSnapshot(value: unknown): value is StoredSnapshot {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.project_id === "string"
    && typeof value.schema_version === "string"
    && typeof value.canonical_digest === "string"
    && typeof value.snapshot_payload === "string"
    && typeof value.status === "string"
    && typeof value.published_at === "string";
}

function isSnapshotDiff(value: unknown): value is SnapshotDiff {
  return isRecord(value)
    && typeof value.project_id === "string"
    && typeof value.base_snapshot_id === "string"
    && typeof value.base_snapshot_digest === "string"
    && typeof value.current_snapshot_id === "string"
    && typeof value.current_snapshot_digest === "string"
    && Array.isArray(value.added_facts)
    && value.added_facts.every(isExtractedFact)
    && Array.isArray(value.removed_facts)
    && value.removed_facts.every(isExtractedFact)
    && Number.isInteger(value.added_count)
    && value.added_count === value.added_facts.length
    && Number.isInteger(value.removed_count)
    && value.removed_count === value.removed_facts.length
    && value.test_selection_status === "not_computed"
    && value.stale_assessment_status === "not_tracked";
}

function isChangeImpact(value: unknown): value is ChangeImpact {
  const isSummary = (item: unknown): item is Record<string, unknown> => isRecord(item)
    && typeof item.id === "string";
  return isRecord(value)
    && typeof value.project_id === "string"
    && typeof value.base_snapshot_id === "string"
    && typeof value.base_snapshot_digest === "string"
    && typeof value.current_snapshot_id === "string"
    && typeof value.current_snapshot_digest === "string"
    && Array.isArray(value.before_paths)
    && value.before_paths.every((item) => isSummary(item) && typeof item.status === "string")
    && Array.isArray(value.after_paths)
    && value.after_paths.every((item) => isSummary(item) && typeof item.status === "string")
    && Array.isArray(value.before_findings)
    && value.before_findings.every((item) => isSummary(item) && typeof item.target === "string")
    && Array.isArray(value.after_findings)
    && value.after_findings.every((item) => isSummary(item) && typeof item.target === "string")
    && (value.assessment_freshness_status === "unchanged"
      || value.assessment_freshness_status === "no_prior_assessments"
      || value.assessment_freshness_status === "stale")
    && Array.isArray(value.stale_assessments)
    && value.stale_assessments.every((item) => isRecord(item)
      && typeof item.assessment_id === "string"
      && typeof item.snapshot_id === "string"
      && typeof item.snapshot_digest === "string"
      && item.status === "stale"
      && typeof item.superseded_by_snapshot_id === "string"
      && typeof item.superseded_by_snapshot_digest === "string"
      && typeof item.detected_at === "string")
    && isRecord(value.test_plan)
    && value.test_plan.status === "planned_not_run"
    && value.test_plan.full_fallback_required === true
    && Array.isArray(value.test_plan.selected_case_ids)
    && value.test_plan.selected_case_ids.every((id) => typeof id === "string")
    && Array.isArray(value.test_plan.skipped_case_ids)
    && value.test_plan.skipped_case_ids.length === 0
    && typeof value.test_plan.selection_reason === "string";
}

function isRevisionProposal(value: unknown): value is RevisionProposal {
  return isRecord(value)
    && typeof value.proposal_id === "string"
    && value.status === "draft"
    && value.approval_status === "pending_review"
    && value.parse_status === "passed"
    && value.build_status === "not_run"
    && typeof value.logical_path === "string"
    && typeof value.base_content_hash === "string"
    && /^[a-f0-9]{64}$/.test(value.base_content_hash)
    && typeof value.revision_content_hash === "string"
    && /^[a-f0-9]{64}$/.test(value.revision_content_hash)
    && typeof value.storage_key === "string"
    && typeof value.manifest_storage_key === "string"
    && typeof value.byte_size === "number"
    && Number.isInteger(value.byte_size)
    && value.byte_size >= 0
    && value.byte_size <= 1_000_000
    && Array.isArray(value.changed_paths)
    && value.changed_paths.length <= 256
    && value.changed_paths.every((path) => typeof path === "string")
    && typeof value.changed_paths_truncated === "boolean"
    && Array.isArray(value.proposed_facts)
    && value.proposed_facts.every(isExtractedFact);
}

function buildArchitectureNodes(facts: ExtractedFact[]): ArchitectureNode[] {
  const components = new Map<string, ExtractedFact>();
  const zones = new Map<string, string>();
  for (const fact of facts) {
    if (fact.predicate === "component_present" && fact.subject.trim()) {
      components.set(fact.subject, fact);
    } else if (fact.predicate === "trust_zone" && fact.object) {
      zones.set(fact.subject, fact.object);
    }
  }
  return Array.from(components.values(), (fact, index) => ({
    fact,
    zone: zones.get(fact.subject),
    x: 100 + (index % 3) * 220,
    y: 60 + Math.floor(index / 3) * 130,
  }));
}

function isSnapshotPayload(value: unknown): value is SnapshotPayload {
  return isRecord(value)
    && Object.keys(value).every((key) => snapshotPayloadFields.has(key))
    && typeof value.source_artifact_hash === "string"
    && /^sha256:[a-f0-9]{64}$/.test(value.source_artifact_hash)
    && Array.isArray(value.facts)
    && value.facts.every(isExtractedFact)
    && Array.isArray(value.coverage_flags)
    && value.coverage_flags.every((flag) => typeof flag === "string")
    && (value.source_artifacts === undefined
      || (Array.isArray(value.source_artifacts)
        && value.source_artifacts.length > 0
        && value.source_artifacts.length <= 10
        && value.source_artifacts.every(isSourceArtifact)));
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (isRecord(value)) {
    const entries = Object.keys(value).sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  const digestHex = Array.from(new Uint8Array(digest),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `sha256:${digestHex}`;
}

async function sourceManifestMatches(payload: SnapshotPayload): Promise<boolean> {
  if (!payload.source_artifacts) return true;
  const paths = new Set<string>();
  let totalBytes = 0;
  for (let index = 0; index < payload.source_artifacts.length; index += 1) {
    const artifact = payload.source_artifacts[index];
    const pathKey = artifact.logical_path.toLowerCase();
    if (paths.has(pathKey)
        || (index > 0 && payload.source_artifacts[index - 1].logical_path >= artifact.logical_path)) {
      return false;
    }
    paths.add(pathKey);
    totalBytes += artifact.byte_size;
  }
  if (totalBytes > 5_000_000) return false;
  if (payload.source_artifacts.length === 1) {
    return payload.source_artifacts[0].content_hash === payload.source_artifact_hash;
  }
  return await sha256(canonicalJson(payload.source_artifacts)) === payload.source_artifact_hash;
}

function downloadBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }
}

function markdownText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\r\n]+/g, " ")
    .replace(/[\\`*_{}\[\]()#+.!|~]/g, "\\$&");
}

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("The selected file could not be read as text."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("The selected file could not be read."));
    reader.onabort = () => reject(new Error("Reading the selected file was cancelled."));
    reader.readAsText(file);
  });
}

function isImportedSnapshot(value: unknown): value is ImportedSnapshot {
  return isRecord(value)
    && Object.keys(value).every((key) => importedSnapshotFields.has(key))
    && value.schema_version === "1.0"
    && typeof value.project_id === "string"
    && value.project_id.length > 0
    && typeof value.snapshot_id === "string"
    && value.snapshot_id.length > 0
    && typeof value.canonical_digest === "string"
    && /^sha256:[a-f0-9]{64}$/.test(value.canonical_digest)
    && typeof value.published_at === "string"
    && value.published_at.length > 0
    && isSnapshotPayload(value.payload);
}

type AssessmentResult = {
  id: string;
  snapshot_id: string;
  snapshot_digest: string;
  findings: Array<{
    id: string;
    target: string;
    classification: string;
    disposition: string;
    title: string;
    risk_state: string;
    evidence: string[];
    missing_evidence: string[];
    knowledge_entry_ids: string[];
  }>;
  obligations: Array<{
    id: string;
    intended_property: string;
    adversarial_oracle: string;
    benign_oracle: string;
    status: string;
    evidence: string[];
  }>;
  paths: Array<{
    id: string;
    goal: string;
    status: string;
    nodes: string[];
    evidence: string[];
    prerequisites: Array<{ predicate: string; state: string }>;
  }>;
  diagnostics: string[];
  coverage_flags: string[];
  search_complete: boolean;
};

function csvCell(value: string): string {
  const safeValue = /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function htmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createAssessmentCsv(projectId: string, snapshotId: string, assessment: AssessmentResult): string {
  const headers = [
    "project_id",
    "snapshot_id",
    "snapshot_digest",
    "assessment_id",
    "record_type",
    "id",
    "classification",
    "disposition",
    "status",
    "title",
    "target",
    "risk_state",
    "evidence",
    "missing_evidence",
    "knowledge_entry_ids",
    "nodes",
    "prerequisites",
    "adversarial_oracle",
    "benign_oracle",
  ];
  const context = [projectId, snapshotId, assessment.snapshot_digest, assessment.id];
  const rows = [
    ...assessment.findings.map((finding) => [
      ...context,
      "finding",
      finding.id,
      finding.classification,
      finding.disposition,
      "",
      finding.title,
      finding.target,
      finding.risk_state,
      JSON.stringify(finding.evidence),
      JSON.stringify(finding.missing_evidence),
      JSON.stringify(finding.knowledge_entry_ids),
      "",
      "",
      "",
      "",
    ]),
    ...assessment.paths.map((path) => [
      ...context,
      "path",
      path.id,
      "",
      "",
      path.status,
      path.goal,
      "",
      "",
      JSON.stringify(path.evidence),
      "",
      "",
      JSON.stringify(path.nodes),
      JSON.stringify(path.prerequisites),
      "",
      "",
    ]),
    ...assessment.obligations.map((obligation) => [
      ...context,
      "obligation",
      obligation.id,
      "",
      "",
      obligation.status,
      obligation.intended_property,
      "",
      "",
      JSON.stringify(obligation.evidence),
      "",
      "",
      "",
      "",
      obligation.adversarial_oracle,
      obligation.benign_oracle,
    ]),
  ];
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function createAssessmentSarif(
  projectId: string,
  snapshotId: string,
  assessment: AssessmentResult,
): string {
  const rules = assessment.findings.map((finding) => ({
    id: finding.id,
    name: finding.title,
    shortDescription: { text: finding.title },
    fullDescription: {
      text: `${finding.classification}; snapshot-derived candidate only; ${finding.missing_evidence.join("; ") || "missing evidence not listed"}`,
    },
    properties: {
      sentinelxProjectId: projectId,
      sentinelxSnapshotId: snapshotId,
      sentinelxSnapshotDigest: assessment.snapshot_digest,
      sentinelxClassification: finding.classification,
      sentinelxDisposition: finding.disposition,
      sentinelxRiskState: finding.risk_state,
    },
  }));
  const results = assessment.findings.map((finding) => ({
    ruleId: finding.id,
    level: "warning",
    message: {
      text: `${finding.title}. Candidate finding only; dynamic evidence and real-vehicle observations are not established.`,
    },
    locations: [{
      physicalLocation: {
        artifactLocation: {
          uri: `sentinel-x://${encodeURIComponent(projectId)}/${encodeURIComponent(snapshotId)}`,
        },
      },
    }],
    properties: {
      evidence: finding.evidence,
      missingEvidence: finding.missing_evidence,
      knowledgeEntryIds: finding.knowledge_entry_ids,
      riskState: finding.risk_state,
    },
  }));
  return JSON.stringify({
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: {
        driver: {
          name: "Sentinel-X",
          informationUri: "https://github.com/Nithish-1622/sentinal-x",
          rules,
        },
      },
      results,
      properties: {
        projectId,
        snapshotId,
        snapshotDigest: assessment.snapshot_digest,
        assessmentId: assessment.id,
        simulationOnly: true,
      },
    }],
  }, null, 2) + "\n";
}

function createPrintableAssessmentHtml(
  projectId: string,
  projectName: string,
  snapshot: SnapshotResult,
  assessment: AssessmentResult,
  generatedAt: string,
): string {
  const findings = assessment.findings.length
    ? `<ul>${assessment.findings.map((finding) => `<li>
        <h3>${htmlText(finding.title)}</h3>
        <p>${htmlText(finding.classification)} — ${htmlText(finding.disposition)};
          risk ${htmlText(finding.risk_state)}; target ${htmlText(finding.target)}</p>
        <p>Evidence: ${htmlText(finding.evidence.join(", ") || "none")}</p>
        <p>Missing evidence: ${htmlText(finding.missing_evidence.join(", ") || "none")}</p>
        <p>Knowledge entries: ${htmlText(finding.knowledge_entry_ids.join(", ") || "none")}</p>
      </li>`).join("")}</ul>`
    : "<p>No candidate findings were derived from the available facts.</p>";
  const paths = assessment.paths.length
    ? `<ul>${assessment.paths.map((path) => `<li>
        <h3>${htmlText(path.goal)}</h3>
        <p>Status: ${htmlText(path.status)}</p>
        <p>Nodes: ${htmlText(path.nodes.join(" → "))}</p>
        <p>Evidence: ${htmlText(path.evidence.join(", ") || "none")}</p>
        <p>Prerequisites: ${htmlText(path.prerequisites.map((item) =>
          `${item.predicate}=${item.state}`).join(", ") || "none")}</p>
      </li>`).join("")}</ul>`
    : "<p>No external-to-diagnostic paths were derived.</p>";
  const obligations = assessment.obligations.length
    ? `<ul>${assessment.obligations.map((obligation) => `<li>
        <h3>${htmlText(obligation.intended_property)}</h3>
        <p>Status: ${htmlText(obligation.status)}</p>
        <p>Adversarial oracle: ${htmlText(obligation.adversarial_oracle)}</p>
        <p>Benign oracle: ${htmlText(obligation.benign_oracle)}</p>
        <p>Source evidence: ${htmlText(obligation.evidence.join(", ") || "none")}</p>
      </li>`).join("")}</ul>`
    : "<p>No validation obligations were derived.</p>";
  const diagnostics = assessment.diagnostics.length
    ? `<ul>${assessment.diagnostics.map((item) => `<li>${htmlText(item)}</li>`).join("")}</ul>`
    : "<p>No diagnostics reported.</p>";
  const coverage = assessment.coverage_flags.length
    ? assessment.coverage_flags.map(htmlText).join(", ")
    : "none reported";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Sentinel-X assurance report</title>
  <style>
    body{font:16px/1.5 system-ui,sans-serif;color:#172033;max-width:900px;margin:2rem auto;padding:0 1rem}
    h1,h2,h3{line-height:1.2}li{margin:1rem 0}.notice{border:2px solid #92400e;padding:1rem}
    code{overflow-wrap:anywhere}.meta{color:#475569}
    @media print{body{max-width:none;margin:0;padding:0}.notice{break-inside:avoid}h2{break-after:avoid}}
  </style>
</head>
<body>
  <h1>Sentinel-X assurance report</h1>
  <p class="notice"><strong>Simulation-only scope.</strong> This report does not represent a production-vehicle,
    real ECU, or CAN hardware validation.</p>
  <dl class="meta">
    <dt>Report version</dt><dd>1.0</dd>
    <dt>Project</dt><dd>${htmlText(projectName)} (${htmlText(projectId)})</dd>
    <dt>Snapshot</dt><dd>${htmlText(snapshot.id)}</dd>
    <dt>Snapshot digest</dt><dd><code>${htmlText(snapshot.canonical_digest)}</code></dd>
    <dt>Assessment</dt><dd>${htmlText(assessment.id)}</dd>
    <dt>Generated at</dt><dd>${htmlText(generatedAt)}</dd>
  </dl>
  <p>Use your browser's Print command to print or save this report as PDF.</p>
  <h2>Findings</h2>${findings}
  <h2>Attack paths</h2>${paths}
  <h2>Validation obligations</h2>${obligations}
  <h2>Analysis scope</h2>
  <ul>
    <li>Coverage flags: ${coverage}</li>
    <li>Path search complete: ${assessment.search_complete ? "yes" : "no"}</li>
    <li>Results are limited to the uploaded artifact and supported deterministic rules.</li>
    <li>Findings and paths do not establish exploitability or production-vehicle safety.</li>
    <li>Dynamic simulator observations are not included; review project run history separately.</li>
  </ul>
  <h2>Diagnostics</h2>${diagnostics}
</body>
</html>
`;
}

type AiCapabilities = {
  provider_mode: "fixture" | "openai";
  live_provider: boolean;
  external_egress_enabled: boolean;
  external_consent_required: boolean;
  model: string;
  label: string;
};

type ThreatProposalResponse = {
  id: string;
  provider_mode: "fixture" | "openai";
  model: string;
  prompt_version: string;
  kind: "threat";
  proposal: {
    title: string;
    target: string;
    missing_evidence: string[];
  };
  authoritative: false;
  review_required: true;
};

type FindingProposal = ThreatProposalResponse & { finding_id: string };

type WhatIfPath = {
  id: string;
  goal: string;
  status: "blocked" | "supported" | "conditional";
  nodes: string[];
};

type WhatIfResponse = {
  project_id: string;
  snapshot_id: string;
  snapshot_digest: string;
  counterfactual_only: true;
  assumptions: string[];
  before: WhatIfPath[];
  after: WhatIfPath[];
  limitations: string[];
};

type FindingWhatIf = WhatIfResponse & { finding_id: string };

export default function App() {
  const [projectId, setProjectId] = useState("demo-project");
  const [projectName, setProjectName] = useState("Synthetic Automotive Demo");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [knowledgePack, setKnowledgePack] = useState<KnowledgePack | null>(null);
  const [knowledgeBusy, setKnowledgeBusy] = useState(false);
  const [knowledgeError, setKnowledgeError] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [runHistory, setRunHistory] = useState<RunResult[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");
  const [htmlReportError, setHtmlReportError] = useState("");
  const [csvError, setCsvError] = useState("");
  const [sarifError, setSarifError] = useState("");
  const [bundleError, setBundleError] = useState("");
  const [approvalDigest, setApprovalDigest] = useState<string | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const [variant, setVariant] = useState("missing_authorization");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [irImportBusy, setIrImportBusy] = useState(false);
  const [irImportError, setIrImportError] = useState("");
  const [importedSnapshot, setImportedSnapshot] = useState<ImportedSnapshot | null>(null);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [sourceArtifacts, setSourceArtifacts] = useState<SourceArtifact[]>([]);
  const [snapshot, setSnapshot] = useState<SnapshotResult | null>(null);
  const [snapshotHistory, setSnapshotHistory] = useState<StoredSnapshot[]>([]);
  const [diffBaseSnapshotId, setDiffBaseSnapshotId] = useState("");
  const [snapshotDiff, setSnapshotDiff] = useState<SnapshotDiff | null>(null);
  const [changeImpact, setChangeImpact] = useState<ChangeImpact | null>(null);
  const [snapshotDiffBusy, setSnapshotDiffBusy] = useState(false);
  const [snapshotDiffError, setSnapshotDiffError] = useState("");
  const [revisionProposal, setRevisionProposal] = useState<RevisionProposal | null>(null);
  const [revisionBusy, setRevisionBusy] = useState(false);
  const [revisionError, setRevisionError] = useState("");
  const [assessment, setAssessment] = useState<AssessmentResult | null>(null);
  const [selectedArchitectureFact, setSelectedArchitectureFact] = useState<ExtractedFact | null>(null);
  const [architectureSearch, setArchitectureSearch] = useState("");
  const [architectureZone, setArchitectureZone] = useState("all");
  const [aiCapabilities, setAiCapabilities] = useState<AiCapabilities | null>(null);
  const [aiCapabilitiesError, setAiCapabilitiesError] = useState("");
  const [aiExternalConsent, setAiExternalConsent] = useState(false);
  const [aiProposal, setAiProposal] = useState<FindingProposal | null>(null);
  const [aiProposalBusy, setAiProposalBusy] = useState(false);
  const [aiProposalError, setAiProposalError] = useState("");
  const [whatIfResult, setWhatIfResult] = useState<FindingWhatIf | null>(null);
  const [whatIfBusy, setWhatIfBusy] = useState(false);
  const [whatIfError, setWhatIfError] = useState("");
  const projectChangeDisabled = projectBusy || importBusy || irImportBusy
    || revisionBusy || snapshotDiffBusy || busy || historyBusy || exportBusy
    || reportBusy || aiProposalBusy || whatIfBusy;

  useEffect(() => {
    let active = true;
    getJson<unknown>("/api/ai/capabilities")
      .then((value) => {
        if (!isAiCapabilities(value)) {
          throw new Error("AI provider capabilities response is invalid.");
        }
        if (active) {
          setAiCapabilities(value);
          setAiCapabilitiesError("");
        }
      })
      .catch((e: unknown) => {
        if (active) {
          setAiCapabilities(null);
          setAiCapabilitiesError(e instanceof Error ? e.message : "AI provider status is unavailable.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  function openProject(project: Project) {
    setProjectId(project.id);
    setProjectName(project.name);
    setExtraction(null);
    setSourceArtifacts([]);
    setSnapshot(null);
    setSnapshotHistory([]);
    setDiffBaseSnapshotId("");
    setSnapshotDiff(null);
    setChangeImpact(null);
    setSnapshotDiffError("");
    setRevisionProposal(null);
    setRevisionError("");
    setBundleError("");
    setAssessment(null);
    setSelectedArchitectureFact(null);
    setArchitectureSearch("");
    setArchitectureZone("all");
    setAiProposal(null);
    setAiProposalError("");
    setAiExternalConsent(false);
    setWhatIfResult(null);
    setWhatIfError("");
    setCsvError("");
    setSarifError("");
    setApprovalDigest(null);
    setApprovalError("");
    setApprovalBusy(false);
    setHtmlReportError("");
    setResult(null);
    setRunHistory([]);
    setImportError("");
    setProjectError("");
    setHistoryError("");
    setExportError("");
    setReportError("");
    setIrImportError("");
    setImportedSnapshot(null);
    setError("");
  }

  async function refreshProjects() {
    setProjectBusy(true);
    setProjectError("");
    try {
      const activeProjects = (await getJson<Project[]>("/api/workspace/projects"))
        .filter((project) => !project.archived_at);
      setProjects(activeProjects);
      if (!activeProjects.some((project) => project.id === projectId) && activeProjects[0]) {
        openProject(activeProjects[0]);
      }
    } catch (e) {
      setProjectError(e instanceof Error ? e.message : "Unable to load projects.");
    } finally {
      setProjectBusy(false);
    }
  }

  async function loadKnowledgePack() {
    setKnowledgeBusy(true);
    setKnowledgeError("");
    try {
      const value: unknown = await getJson<unknown>(
        "/api/reasoning/knowledge/packs/sentinelx.automotive-diagnostics",
      );
      if (!isKnowledgePack(value)
          || value.pack_id !== "sentinelx.automotive-diagnostics") {
        throw new Error("Knowledge service returned an unsupported pack.");
      }
      setKnowledgePack(value);
    } catch (e) {
      setKnowledgeError(e instanceof Error ? e.message : "Unable to load offline knowledge.");
    } finally {
      setKnowledgeBusy(false);
    }
  }

  async function archiveCurrentProject() {
    setProjectBusy(true);
    setProjectError("");
    try {
      await postJson<Project>(
        `/api/workspace/projects/${encodeURIComponent(projectId)}/archive`,
        {},
      );
      const remaining = projects.filter((project) => project.id !== projectId);
      setProjects(remaining);
      if (remaining[0]) {
        openProject(remaining[0]);
      }
    } catch (e) {
      setProjectError(e instanceof Error ? e.message : "Unable to archive project.");
    } finally {
      setProjectBusy(false);
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProjectBusy(true);
    setProjectError("");
    try {
      const project = await postJson<Project>("/api/workspace/projects", {
        name: newProjectName.trim(),
        domain: "automotive",
        scope: "",
      });
      setProjects((current) => [project, ...current.filter(({ id }) => id !== project.id)]);
      openProject(project);
      setNewProjectName("");
    } catch (e) {
      setProjectError(e instanceof Error ? e.message : "Unable to create project.");
    } finally {
      setProjectBusy(false);
    }
  }

  async function refreshRunHistory() {
    setHistoryBusy(true);
    setHistoryError("");
    try {
      setRunHistory(await getJson<RunResult[]>(
        `/api/validation/projects/${encodeURIComponent(projectId)}/test-runs`,
      ));
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : "Unable to load persisted test runs.");
    } finally {
      setHistoryBusy(false);
    }
  }

  async function refreshSnapshotHistory(currentSnapshotId?: string) {
    setSnapshotDiffError("");
    try {
      const history: unknown = await getJson<unknown>(
        `/api/workspace/projects/${encodeURIComponent(projectId)}/snapshots`,
      );
      if (!Array.isArray(history) || !history.every(isStoredSnapshot)) {
        throw new Error("Workspace snapshot history response is invalid.");
      }
      setSnapshotHistory(history);
      if (currentSnapshotId) {
        const previousSnapshots = history.filter((item) =>
          item.project_id === projectId && item.id !== currentSnapshotId && item.status === "published");
        setDiffBaseSnapshotId(previousSnapshots.at(-1)?.id ?? "");
      } else if (!history.some((item) => item.id === diffBaseSnapshotId)) {
        setDiffBaseSnapshotId("");
      }
    } catch (e) {
      setSnapshotDiffError(e instanceof Error ? e.message : "Unable to load snapshot history.");
    }
  }

  async function compareCurrentSnapshot() {
    setSnapshotDiffBusy(true);
    setSnapshotDiff(null);
    setChangeImpact(null);
    setSnapshotDiffError("");
    try {
      if (!snapshot || !diffBaseSnapshotId || diffBaseSnapshotId === snapshot.id) {
        throw new Error("Choose an earlier project snapshot to compare.");
      }
      const base = snapshotHistory.find((item) =>
        item.id === diffBaseSnapshotId && item.project_id === projectId && item.status === "published");
      if (!base) throw new Error("The selected base snapshot is not in this project.");

      const value: unknown = await postJson<unknown>(
        `/api/workspace/projects/${encodeURIComponent(projectId)}/snapshot-diffs`,
        { base_snapshot_id: base.id, current_snapshot_id: snapshot.id },
      );
      if (!isSnapshotDiff(value)
          || value.project_id !== projectId
          || value.base_snapshot_id !== base.id
          || value.base_snapshot_digest !== base.canonical_digest
          || value.current_snapshot_id !== snapshot.id
          || value.current_snapshot_digest !== snapshot.canonical_digest) {
        throw new Error("Snapshot comparison response does not match the selected snapshots.");
      }
      setSnapshotDiff(value);
      const impact: unknown = await postJson<unknown>(
        `/api/reasoning/projects/${encodeURIComponent(projectId)}/change-impact`,
        { base_snapshot_id: base.id, current_snapshot_id: snapshot.id },
      );
      if (!isChangeImpact(impact)
          || impact.project_id !== projectId
          || impact.base_snapshot_id !== base.id
          || impact.base_snapshot_digest !== base.canonical_digest
          || impact.current_snapshot_id !== snapshot.id
          || impact.current_snapshot_digest !== snapshot.canonical_digest) {
        throw new Error("Reasoning impact response does not match the selected snapshots.");
      }
      setChangeImpact(impact);
    } catch (e) {
      setSnapshotDiffError(e instanceof Error ? e.message : "Unable to compare project snapshots.");
    } finally {
      setSnapshotDiffBusy(false);
    }
  }

  async function importTopology(files: File[]) {
    setImportBusy(true);
    setUploadProgress(0);
    setImportError("");
    setExportError("");
    setExtraction(null);
    setSourceArtifacts([]);
    setSnapshot(null);
    setSnapshotDiff(null);
    setChangeImpact(null);
    setSnapshotDiffError("");
    setRevisionProposal(null);
    setRevisionError("");
    setAssessment(null);
    setSelectedArchitectureFact(null);
    setArchitectureSearch("");
    setArchitectureZone("all");
    setAiProposal(null);
    setAiProposalError("");
    setAiExternalConsent(false);
    setWhatIfResult(null);
    setWhatIfError("");
    setCsvError("");
    setHtmlReportError("");
    try {
      if (files.length === 0 || files.length > 10) {
        throw new Error("Choose between one and ten JSON artifacts.");
      }
      const totalBytes = files.reduce((total, file) => total + file.size, 0);
      if (totalBytes > 5_000_000) {
        throw new Error("The combined JSON artifact size cannot exceed 5,000,000 bytes.");
      }
      const paths = new Set<string>();
      for (const file of files) {
        const pathKey = file.name.toLowerCase();
        if (file.size === 0 || file.size > 1_000_000) {
          throw new Error(`${file.name}: each artifact must be non-empty and no larger than 1,000,000 bytes.`);
        }
        if (!file.name.toLowerCase().endsWith(".json")
            || (file.type && file.type !== "application/json")) {
          throw new Error(`${file.name}: only application/json files with a .json filename are supported.`);
        }
        if (paths.has(pathKey)) {
          throw new Error(`${file.name}: duplicate logical filenames are not allowed in one import.`);
        }
        paths.add(pathKey);
      }

      let completedBytes = 0;
      const extractedArtifacts: ExtractionResult[] = [];
      for (const file of files) {
        const response = await uploadArtifact(file, projectId, (percentage) => {
          setUploadProgress(Math.floor((completedBytes + (file.size * percentage / 100)) / totalBytes * 100));
        });
        if (!response.ok) throw new Error(`${file.name}: extraction request failed with HTTP ${response.status}.`);
        const payload: unknown = await response.json();
        if (!isExtractionResult(payload)
            || payload.logical_path !== file.name
            || payload.byte_size !== file.size
            || payload.storage_key !== `projects/${projectId}/${payload.content_hash}`) {
          throw new Error(`${file.name}: artifact extraction response does not match the uploaded file.`);
        }
        if (payload.status !== "completed") {
          throw new Error(`${file.name}: ${payload.diagnostics.join(", ") || "artifact extraction failed."}`);
        }
        extractedArtifacts.push(payload);
        completedBytes += file.size;
      }
      setUploadProgress(null);

      extractedArtifacts.sort((left, right) => left.logical_path < right.logical_path ? -1 : 1);
      const manifest: SourceArtifact[] = extractedArtifacts.map((artifact) => ({
        logical_path: artifact.logical_path,
        content_hash: `sha256:${artifact.content_hash}`,
        byte_size: artifact.byte_size,
      }));
      const sourceArtifactHash = manifest.length === 1
        ? manifest[0].content_hash
        : await sha256(canonicalJson(manifest));
      const facts = extractedArtifacts.flatMap((artifact) => artifact.facts.map((fact) => ({
        ...fact,
        locator: manifest.length === 1
          ? fact.locator
          : `${encodeURIComponent(artifact.logical_path)}::${fact.locator}`,
      })));
      const extracted = { ...extractedArtifacts[0], facts };
      setExtraction(extracted);
      setSourceArtifacts(manifest);

      for (const artifact of extractedArtifacts) {
        await postJson(`/api/workspace/projects/${encodeURIComponent(projectId)}/artifacts`, {
          logical_path: artifact.logical_path,
          kind: "application/json",
          content_hash: `sha256:${artifact.content_hash}`,
          storage_key: artifact.storage_key,
          byte_size: artifact.byte_size,
        });
      }
      const published = await postJson<SnapshotResult>(
        `/api/workspace/projects/${encodeURIComponent(projectId)}/snapshots`,
        {
          source_artifact_hash: sourceArtifactHash,
          source_artifacts: manifest,
          facts,
          coverage_flags: [],
        },
      );
      setSnapshot(published);
      setApprovalDigest(null);
      setApprovalError("");
      setAssessment(await postJson<AssessmentResult>(
        `/api/reasoning/projects/${encodeURIComponent(projectId)}/assessments`,
        { snapshot_id: published.id },
      ));
      setSnapshotDiff(null);
      await refreshSnapshotHistory(published.id);
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "Unable to complete import and assessment.");
    } finally {
      setImportBusy(false);
      setUploadProgress(null);
    }
  }

  async function proposeJsonRevision(file: File) {
    setRevisionBusy(true);
    setRevisionError("");
    setRevisionProposal(null);
    try {
      if (!extraction || !snapshot) {
        throw new Error("Import and publish a base artifact before proposing a revision.");
      }
      if (file.size === 0 || file.size > 1_000_000) {
        throw new Error("Choose a non-empty revised JSON artifact no larger than 1,000,000 bytes.");
      }
      if (!file.name.toLowerCase().endsWith(".json")
          || (file.type && file.type !== "application/json")) {
        throw new Error("Only application/json files with a .json filename are supported.");
      }

      const response = await fetch("/api/artifact/revisions", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Project-Id": projectId,
          "X-Logical-Path": extraction.logical_path,
          "X-Base-Content-Hash": extraction.content_hash,
          "X-Artifact-Kind": "application/json",
        },
        body: file,
      });
      if (!response.ok) throw new Error(`Revision proposal request failed: ${response.status}`);
      const payload: unknown = await response.json();
      if (!isRevisionProposal(payload)
          || payload.base_content_hash !== extraction.content_hash
          || payload.logical_path !== extraction.logical_path) {
        throw new Error("Revision proposal response is invalid or bound to a different base.");
      }
      setRevisionProposal(payload);
    } catch (e) {
      setRevisionError(e instanceof Error ? e.message : "Unable to propose a JSON revision.");
    } finally {
      setRevisionBusy(false);
    }
  }

  async function importCanonicalSnapshot(file: File) {
    setIrImportBusy(true);
    setIrImportError("");
    setImportedSnapshot(null);
    try {
      if (file.size === 0 || file.size > 1_000_000) {
        throw new Error("Choose a non-empty exported IR JSON file no larger than 1,000,000 bytes.");
      }
      if (!file.name.toLowerCase().endsWith(".json")
          || (file.type && file.type !== "application/json")) {
        throw new Error("Only application/json files with a .json filename are supported.");
      }

      const fileText = await readFileText(file);
      let parsed: unknown;
      try {
        parsed = JSON.parse(fileText);
      } catch {
        throw new Error("The selected file is not valid JSON.");
      }
      if (!isImportedSnapshot(parsed)) {
        throw new Error("The selected file is not a supported Sentinel-X snapshot export.");
      }
      if (!await sourceManifestMatches(parsed.payload)) {
        throw new Error("The imported source artifact manifest does not match its digest.");
      }
      if (await sha256(canonicalJson(parsed.payload)) !== parsed.canonical_digest) {
        throw new Error("The imported snapshot payload does not match its canonical digest.");
      }
      setImportedSnapshot(parsed);
    } catch (e) {
      setIrImportError(e instanceof Error ? e.message : "Unable to validate the imported snapshot.");
    } finally {
      setIrImportBusy(false);
    }
  }

  async function exportCanonicalSnapshot() {
    if (!snapshot) return;

    setExportBusy(true);
    setExportError("");
    try {
      const stored = await getJson<StoredSnapshot>(
        `/api/workspace/projects/${encodeURIComponent(projectId)}/snapshots/${encodeURIComponent(snapshot.id)}`,
      );
      if (stored.id !== snapshot.id
          || stored.project_id !== projectId
          || stored.schema_version !== "1.0"
          || stored.status !== "published"
          || !/^sha256:[a-f0-9]{64}$/.test(stored.canonical_digest)
          || !stored.published_at) {
        throw new Error("The stored snapshot metadata is invalid or does not match this project.");
      }

      let payload: unknown;
      try {
        payload = JSON.parse(stored.snapshot_payload);
      } catch {
        throw new Error("The stored snapshot payload is not valid JSON.");
      }
      if (!isSnapshotPayload(payload)) {
        throw new Error("The stored snapshot payload does not match the supported IR shape.");
      }
      if (!await sourceManifestMatches(payload)) {
        throw new Error("The stored source artifact manifest does not match its digest.");
      }
      if (await sha256(stored.snapshot_payload) !== stored.canonical_digest) {
        throw new Error("The stored snapshot payload does not match its canonical digest.");
      }

      const exportDocument = {
        schema_version: stored.schema_version,
        project_id: stored.project_id,
        snapshot_id: stored.id,
        canonical_digest: stored.canonical_digest,
        published_at: stored.published_at,
        payload,
      };
      const blob = new Blob([`${JSON.stringify(exportDocument, null, 2)}\n`], {
        type: "application/json",
      });
      downloadBlob(blob, `sentinelx-snapshot-${stored.id}.json`);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Unable to export the canonical snapshot.");
    } finally {
      setExportBusy(false);
    }
  }

  async function exportAssuranceReport() {
    if (!snapshot || !assessment) return;

    setReportBusy(true);
    setReportError("");
    try {
      if (assessment.snapshot_id !== snapshot.id
          || assessment.snapshot_digest !== snapshot.canonical_digest
          || snapshot.schema_version !== "1.0") {
        throw new Error("Snapshot metadata is unsupported or the assessment does not match this snapshot.");
      }

      const lines = [
        "# Sentinel-X assurance report",
        "",
        `- Report version: 1.0`,
        `- Project: ${markdownText(projectName)} (${markdownText(projectId)})`,
        `- Snapshot: ${markdownText(snapshot.id)}`,
        `- Schema version: ${markdownText(snapshot.schema_version)}`,
        `- Canonical digest: ${markdownText(snapshot.canonical_digest)}`,
        `- Assessment: ${markdownText(assessment.id)}`,
        `- Generated at: ${new Date().toISOString()}`,
        "- Scope: synthetic logical analysis only; no real ECU, vehicle, or CAN hardware was tested.",
        "",
        "## Findings",
        "",
      ];
      if (assessment.findings.length === 0) {
        lines.push("No candidate findings were derived from the available facts.", "");
      } else {
        for (const finding of assessment.findings) {
          lines.push(
            `### ${markdownText(finding.title)}`,
            "",
            `- Classification: ${markdownText(finding.classification)}`,
            `- Disposition: ${markdownText(finding.disposition)}`,
            `- Risk state: ${markdownText(finding.risk_state)}`,
            `- Evidence: ${finding.evidence.map(markdownText).join(", ") || "none"}`,
            `- Missing evidence: ${finding.missing_evidence.map(markdownText).join(", ") || "none"}`,
            `- Knowledge entries: ${finding.knowledge_entry_ids.map(markdownText).join(", ") || "none"}`,
            "",
          );
        }
      }
      lines.push("## Attack paths", "");
      if (assessment.paths.length === 0) {
        lines.push("No external-to-diagnostic paths were derived.", "");
      } else {
        for (const path of assessment.paths) {
          lines.push(
            `### ${markdownText(path.goal)}`,
            "",
            `- Status: ${markdownText(path.status)}`,
            `- Nodes: ${path.nodes.map(markdownText).join(" → ")}`,
            `- Prerequisites: ${path.prerequisites.map((item) =>
              `${markdownText(item.predicate)}=${markdownText(item.state)}`).join(", ") || "none"}`,
            "",
          );
        }
      }
      lines.push("## Validation obligations", "");
      if (assessment.obligations.length === 0) {
        lines.push("No validation obligations were derived.", "");
      } else {
        for (const obligation of assessment.obligations) {
          lines.push(
            `### ${markdownText(obligation.id)}`,
            "",
            `- Property: ${markdownText(obligation.intended_property)}`,
            `- Status: ${markdownText(obligation.status)}`,
            `- Adversarial oracle: ${markdownText(obligation.adversarial_oracle)}`,
            `- Benign oracle: ${markdownText(obligation.benign_oracle)}`,
            `- Source evidence: ${obligation.evidence.map(markdownText).join(", ") || "none"}`,
            "",
          );
        }
      }
      lines.push("## Analysis scope", "");
      lines.push(`- Coverage flags: ${assessment.coverage_flags.map(markdownText).join(", ") || "none reported"}`);
      lines.push(`- Path search complete: ${assessment.search_complete ? "yes" : "no"}`);
      lines.push("- Results are limited to the uploaded artifact and the supported deterministic rules.");
      lines.push("- Findings and paths do not establish exploitability or production-vehicle safety.");
      lines.push("- Dynamic simulator run observations are not included; review project run history separately.");
      const diagnostics = assessment.diagnostics.map((diagnostic) => `- ${markdownText(diagnostic)}`);
      lines.push("", "## Diagnostics", "", ...(diagnostics.length ? diagnostics : ["No diagnostics reported."]));

      downloadBlob(
        new Blob([`${lines.join("\n")}\n`], { type: "text/markdown" }),
        `sentinelx-assurance-${assessment.id}.md`,
      );
    } catch (e) {
      setReportError(e instanceof Error ? e.message : "Unable to export the assurance report.");
    } finally {
      setReportBusy(false);
    }
  }

  function exportPrintableHtmlReport() {
    if (!snapshot || !assessment) return;
    setHtmlReportError("");
    try {
      if (assessment.snapshot_id !== snapshot.id
          || assessment.snapshot_digest !== snapshot.canonical_digest
          || snapshot.schema_version !== "1.0") {
        throw new Error("Snapshot metadata is unsupported or the assessment does not match this snapshot.");
      }
      const report = createPrintableAssessmentHtml(
        projectId,
        projectName,
        snapshot,
        assessment,
        new Date().toISOString(),
      );
      downloadBlob(
        new Blob([report], { type: "text/html;charset=utf-8" }),
        `sentinelx-assurance-${assessment.id}.html`,
      );
    } catch (e) {
      setHtmlReportError(e instanceof Error ? e.message : "Unable to export the printable HTML report.");
    }
  }

  function exportAssessmentCsv() {
    if (!snapshot || !assessment) return;
    setCsvError("");
    try {
      if (assessment.snapshot_id !== snapshot.id
          || assessment.snapshot_digest !== snapshot.canonical_digest) {
        throw new Error("The assessment does not match the currently published snapshot.");
      }
      const csv = createAssessmentCsv(projectId, snapshot.id, assessment);
      downloadBlob(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
        `sentinelx-assessment-${assessment.id}.csv`,
      );
    } catch (e) {
      setCsvError(e instanceof Error ? e.message : "Unable to export the assessment CSV.");
    }
  }

  function exportAssessmentSarif() {
    if (!snapshot || !assessment) return;
    setSarifError("");
    try {
      if (assessment.snapshot_id !== snapshot.id
          || assessment.snapshot_digest !== snapshot.canonical_digest) {
        throw new Error("The assessment does not match the currently published snapshot.");
      }
      const sarif = createAssessmentSarif(projectId, snapshot.id, assessment);
      downloadBlob(
        new Blob([sarif], { type: "application/sarif+json;charset=utf-8" }),
        `sentinelx-assessment-${assessment.id}.sarif.json`,
      );
    } catch (e) {
      setSarifError(e instanceof Error ? e.message : "Unable to export the SARIF report.");
    }
  }

  function exportRevisionBundle() {
    if (!revisionProposal) return;
    setBundleError("");
    try {
      const bundle = {
        bundle_type: "sentinelx-revised-artifact-draft",
        bundle_version: "1.0",
        status: "draft_only",
        publication_status: revisionProposal.approval_status,
        parse_status: revisionProposal.parse_status,
        build_status: revisionProposal.build_status,
        proposal_id: revisionProposal.proposal_id,
        logical_path: revisionProposal.logical_path,
        base_content_hash: revisionProposal.base_content_hash,
        revision_content_hash: revisionProposal.revision_content_hash,
        storage_key: revisionProposal.storage_key,
        manifest_storage_key: revisionProposal.manifest_storage_key,
        changed_paths: revisionProposal.changed_paths,
        changed_paths_truncated: revisionProposal.changed_paths_truncated,
        proposed_facts: revisionProposal.proposed_facts,
        limitations: [
          "This bundle contains proposed metadata only; it does not imply publication.",
          "Build validation and simulator re-test are not included.",
          "Original and revised artifact bytes must be downloaded separately from scoped storage.",
        ],
      };
      downloadBlob(
        new Blob([JSON.stringify(bundle, null, 2) + "\n"], {
          type: "application/json;charset=utf-8",
        }),
        `sentinelx-revision-${revisionProposal.proposal_id}.json`,
      );
    } catch (e) {
      setBundleError(e instanceof Error ? e.message : "Unable to export revision bundle.");
    }
  }

  async function approveSyntheticPlan() {
    if (!snapshot) {
      setApprovalError("Publish a snapshot before approving a test plan.");
      return;
    }
    setApprovalBusy(true);
    setApprovalError("");
    try {
      const planPayload = {
        project_id: projectId,
        snapshot_digest: snapshot.canonical_digest,
        fixture_variant: variant,
        adversarial_oracle: "Unauthorized protected operation is rejected",
        benign_oracle: "Authorized protected operation succeeds",
        policy: "require_authorization_fixture",
      };
      const planDigest = await sha256(canonicalJson(planPayload));
      const environmentDigest = await sha256(canonicalJson({
        profile: "logical-v1",
        execution_kind: "synthetic_state_machine",
        transport: "no_can_traffic",
      }));
      const approvalDigest = await sha256(canonicalJson({
        kind: "test_plan",
        plan_digest: planDigest,
        snapshot_digest: snapshot.canonical_digest,
        environment_digest: environmentDigest,
        outcome: "approved",
      }));
      await postJson<unknown>(
        `/api/workspace/projects/${encodeURIComponent(projectId)}/approvals`,
        {
          subject_kind: "test_plan",
          subject_digest: approvalDigest,
          plan_digest: planDigest,
          snapshot_digest: snapshot.canonical_digest,
          environment_digest: environmentDigest,
          outcome: "approved",
        },
      );
      setApprovalDigest(approvalDigest);
    } catch (e) {
      setApprovalError(e instanceof Error ? e.message : "Unable to approve the synthetic test plan.");
    } finally {
      setApprovalBusy(false);
    }
  }

  async function runDemo() {
    setBusy(true);
    setError("");
    try {
      if (!snapshot) {
        throw new Error("Publish a snapshot before running the approved test.");
      }
      if (!approvalDigest) {
        throw new Error("Approve the exact test plan before execution.");
      }
      const planPayload = {
        project_id: projectId,
        snapshot_digest: snapshot.canonical_digest,
        fixture_variant: variant,
        adversarial_oracle: "Unauthorized protected operation is rejected",
        benign_oracle: "Authorized protected operation succeeds",
        policy: "require_authorization_fixture",
      };
      const planDigest = await sha256(canonicalJson(planPayload));
      const environmentDigest = await sha256(canonicalJson({
        profile: "logical-v1",
        execution_kind: "synthetic_state_machine",
        transport: "no_can_traffic",
      }));
      const run = await postJson<RunResult>(
        `/api/validation/projects/${encodeURIComponent(projectId)}/test-runs`,
        {
        plan_digest: planDigest,
        approval_digest: approvalDigest,
        snapshot_digest: snapshot.canonical_digest,
        environment_digest: environmentDigest,
        fixture_variant: variant,
        },
      );
      setResult(run);
      await refreshRunHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to run fixture");
    } finally {
      setBusy(false);
    }
  }

  async function draftThreatProposal(finding: AssessmentResult["findings"][number]) {
    if (!snapshot || !aiCapabilities) return;

    const externalConsent = aiExternalConsent;
    setAiProposalBusy(true);
    setAiProposalError("");
    setAiProposal(null);
    setAiExternalConsent(false);
    try {
      const response = await postJson<unknown>(
        `/api/ai/projects/${encodeURIComponent(projectId)}/ai/proposals`,
        {
          kind: "threat",
          project_id: projectId,
          snapshot_id: snapshot.id,
          allow_external_processing: externalConsent,
          context: {
            snapshot_digest: snapshot.canonical_digest,
            finding: {
              id: finding.id,
              target: finding.target,
              title: finding.title,
              classification: finding.classification,
              disposition: finding.disposition,
              evidence: finding.evidence,
              missing_evidence: finding.missing_evidence,
            },
          },
        },
      );
      if (!isThreatProposalResponse(response)) {
        throw new Error("AI provider returned an unsupported proposal.");
      }
      setAiProposal({ ...response, finding_id: finding.id });
    } catch (e) {
      setAiProposalError(e instanceof Error ? e.message : "Unable to draft an AI proposal.");
    } finally {
      setAiProposalBusy(false);
    }
  }

  async function previewAuthorizationMitigation(finding: AssessmentResult["findings"][number]) {
    if (!snapshot) return;

    setWhatIfBusy(true);
    setWhatIfError("");
    setWhatIfResult(null);
    try {
      const response = await postJson<unknown>(
        `/api/reasoning/projects/${encodeURIComponent(projectId)}/what-if`,
        {
          snapshot_id: snapshot.id,
          authorization_overrides: [{ target: finding.target, state: "SATISFIED" }],
        },
      );
      if (!isWhatIfResponse(response)
          || response.project_id !== projectId
          || response.snapshot_id !== snapshot.id
          || response.snapshot_digest !== snapshot.canonical_digest) {
        throw new Error("Reasoning service returned an unsupported or mismatched what-if result.");
      }
      setWhatIfResult({ ...response, finding_id: finding.id });
    } catch (e) {
      setWhatIfError(e instanceof Error ? e.message : "Unable to preview the mitigation.");
    } finally {
      setWhatIfBusy(false);
    }
  }

  const allArchitectureNodes = buildArchitectureNodes(extraction?.facts ?? []);
  const architectureZones = Array.from(new Set(
    allArchitectureNodes.map((node) => node.zone).filter((zone): zone is string => Boolean(zone)),
  )).sort((left, right) => left.localeCompare(right));
  const normalizedArchitectureSearch = architectureSearch.trim().toLowerCase();
  const matchingArchitectureNodes = allArchitectureNodes.filter(({ fact, zone }) =>
    (architectureZone === "all" || zone === architectureZone)
      && (!normalizedArchitectureSearch
        || `${fact.subject} ${fact.object ?? ""} ${zone ?? ""}`.toLowerCase().includes(normalizedArchitectureSearch)));
  const architectureNodes = matchingArchitectureNodes.slice(0, 100).map((node, index) => ({
    ...node,
    x: 100 + (index % 3) * 220,
    y: 60 + Math.floor(index / 3) * 130,
  }));
  const riskStateCounts = new Map<string, number>();
  assessment?.findings.forEach((finding) => {
    const state = finding.risk_state || "UNKNOWN";
    riskStateCounts.set(state, (riskStateCounts.get(state) ?? 0) + 1);
  });
  const pathStatusCounts = new Map<string, number>();
  assessment?.paths.forEach((path) => {
    pathStatusCounts.set(path.status, (pathStatusCounts.get(path.status) ?? 0) + 1);
  });
  const pendingReviewCount = assessment?.obligations
    .filter((obligation) => obligation.status === "pending_review").length ?? 0;
  const allArchitectureConnections = extraction?.facts
    .filter((fact) => fact.predicate === "communicates_with") ?? [];
  const nodeById = new Map(architectureNodes.map((node) => [node.fact.subject, node]));
  const connectionsInCurrentView = allArchitectureConnections.filter((fact) =>
    fact.object && nodeById.has(fact.subject) && nodeById.has(fact.object));
  const architectureConnections = connectionsInCurrentView.slice(0, 250);
  const graphHeight = Math.max(150, Math.ceil(architectureNodes.length / 3) * 130 + 20);
  const knownComponentIds = new Set(allArchitectureNodes.map((node) => node.fact.subject));
  const danglingConnectionCount = allArchitectureConnections.filter((fact) =>
    !fact.object || !knownComponentIds.has(fact.subject) || !knownComponentIds.has(fact.object)).length;

  return (
    <main className="shell">
      <aside>
        <h1>Sentinel-X</h1>
        <nav aria-label="Primary">
          <button className="active"><Activity /> Overview</button>
          <button><FileSearch /> Artifacts</button>
          <button><ShieldAlert /> Findings</button>
          <button><TestTube2 /> Test Lab</button>
        </nav>
        <div className="mode" role="status" aria-label="AI provider mode">
          <strong>
            {aiCapabilities?.label
              ?? (aiCapabilitiesError ? "AI provider unavailable" : "Checking AI provider")}
          </strong>
          <span>
            {aiCapabilities?.live_provider
              ? `External model: ${aiCapabilities.model}; each request requires consent.`
              : aiCapabilities
                ? "Offline fixture only; not a real model result."
                : aiCapabilitiesError || "Loading provider capabilities."}
          </span>
        </div>
        {aiCapabilities?.live_provider && <label>
          <input
            type="checkbox"
            checked={aiExternalConsent}
            onChange={(event) => setAiExternalConsent(event.target.checked)}
          />
          Allow the selected finding summary and evidence locators to be sent to
          {" "}{aiCapabilities.model}. Raw artifacts are not included.
        </label>}
      </aside>
      <section className="content">
        <header>
          <div><p>Project / {projectId}</p><h2>{projectName}</h2></div>
        </header>
        <section className="import-panel" aria-label="Project management">
          <h3>Projects</h3>
          <button onClick={refreshProjects} disabled={projectBusy}>
            {projectBusy ? "Loading projects..." : "Refresh projects"}
          </button>
          <button
            onClick={archiveCurrentProject}
            disabled={projectChangeDisabled
              || projects.length < 2
              || !projects.some((project) => project.id === projectId)}
          >
            Archive current project
          </button>
          {projects.length === 1 && projects[0].id === projectId
            && <p>Create another project before archiving the last active project.</p>}
          {projects.length > 0 && <label>Open project
            <select
              value={projectId}
              disabled={projectChangeDisabled}
              onChange={(event) => {
                const project = projects.find(({ id }) => id === event.target.value);
                if (project) openProject(project);
              }}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </label>}
          <form onSubmit={(event) => { void createProject(event); }}>
            <label htmlFor="new-project-name">New project name</label>
            <input
              id="new-project-name"
              value={newProjectName}
              maxLength={255}
              required
              disabled={projectChangeDisabled}
              onChange={(event) => setNewProjectName(event.target.value)}
            />
            <button type="submit" disabled={projectChangeDisabled || !newProjectName.trim()}>
              Create project
            </button>
          </form>
          {projectError && <p className="error" role="alert">{projectError}</p>}
        </section>
        <section className="import-panel" aria-label="Offline knowledge pack">
          <h3>Offline knowledge</h3>
          <p>Curated reference subset; it does not prove a threat or control state.</p>
          <button onClick={() => { void loadKnowledgePack(); }} disabled={knowledgeBusy}>
            {knowledgeBusy ? "Loading knowledge..." : "Load offline knowledge pack"}
          </button>
          {knowledgeError && <p className="error" role="alert">{knowledgeError}</p>}
          {knowledgePack && <section aria-label="Knowledge pack details">
            <h4>{knowledgePack.title}</h4>
            <p>Version {knowledgePack.version}. {knowledgePack.coverage}</p>
            <p>{knowledgePack.source_policy}</p>
            <h5>Reference sources</h5>
            <ul>{knowledgePack.sources.map((source) => (
              <li key={source.source_id}>
                <a href={source.uri} target="_blank" rel="noreferrer noopener">
                  {source.taxonomy}: {source.title}
                </a>
                {" "}({source.revision}).{" "}
                <a href={source.terms_uri} target="_blank" rel="noreferrer noopener">Terms</a>
                {" "}{source.license_note}
              </li>
            ))}</ul>
            <h5>Candidate mappings</h5>
            <ul>{knowledgePack.entries.map((entry) => (
              <li key={entry.entry_id}>
                <strong>{entry.title}</strong>
                <p>{entry.summary}</p>
                <p>References: {entry.taxonomy_refs.join(", ")}.</p>
                <p>Applied by deterministic rules: {entry.rule_ids.join(", ")}.</p>
                <p>Mitigation reference: {entry.mitigation_refs.join(", ")}.</p>
                <p>{entry.evidence_limit}</p>
              </li>
            ))}</ul>
          </section>}
        </section>
        <div className="banner">Simulation-only. No real ECU, CAN hardware or vehicle operations.</div>
        <section className="import-panel" aria-labelledby="import-title">
          <h3 id="import-title">Import topology JSON</h3>
          <p>Upload one to ten synthetic or authorized JSON files (maximum 1 MB each, 5 MB combined). Original bytes are stored in the local artifact store.</p>
          <label htmlFor="artifact-upload">Engineering artifact</label>
          <input
            id="artifact-upload"
            type="file"
            accept=".json,.yaml,.yml,.md,.markdown,.c,.h,.cpp,.hpp,.cc,.arxml,application/json,application/yaml,text/markdown,text/x-c,text/x-c++,application/vnd.autosar.arxml"
            multiple
            disabled={importBusy || revisionBusy}
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              if (files.length) void importTopology(files);
            }}
          />
          {importBusy && uploadProgress !== null && <div>
            <label htmlFor="artifact-upload-progress">Artifact upload progress</label>
            <progress
              id="artifact-upload-progress"
              aria-label="Artifact upload progress"
              max={100}
              value={uploadProgress}
            />
            <p>{uploadProgress}% uploaded</p>
          </div>}
          {importBusy && <p role="status">
            {uploadProgress === null ? "Extracting and publishing…" : "Uploading artifacts…"}
          </p>}
          {importError && <p className="error" role="alert">{importError}</p>}
          <h4>Validate exported canonical IR</h4>
          <p>Inspect a saved Sentinel-X snapshot without publishing or changing project data.</p>
          <label htmlFor="ir-upload">Canonical IR JSON export</label>
          <input
            id="ir-upload"
            type="file"
            accept=".json,application/json"
            disabled={irImportBusy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importCanonicalSnapshot(file);
            }}
          />
          {irImportBusy && <p role="status">Validating exported snapshot…</p>}
          {irImportError && <p className="error" role="alert">{irImportError}</p>}
          {importedSnapshot && <section aria-label="Imported snapshot preview">
            <h4>Validated read-only snapshot</h4>
            <p>Schema {importedSnapshot.schema_version}; project <code>{importedSnapshot.project_id}</code>;
              snapshot <code>{importedSnapshot.snapshot_id}</code>.</p>
            <p>Canonical digest: <code>{importedSnapshot.canonical_digest}</code></p>
            <p>This imported file is a preview only; it has not been published to the current project.</p>
            <ul className="fact-list">
              {importedSnapshot.payload.facts.map((fact, index) => (
                <li key={`${fact.locator}-${index}`}>
                  <code>{fact.locator}</code> — {fact.predicate}: {fact.subject}
                  {fact.object ? ` → ${fact.object}` : ""} ({fact.evidence_level}, {fact.assertion_kind})
                </li>
              ))}
            </ul>
          </section>}
          {extraction && <>
            {sourceArtifacts.length === 1 && <p>
              Artifact SHA-256: <code>{extraction.content_hash}</code> ({extraction.byte_size} bytes)
            </p>}
            <p>Extracted {extraction.facts.length} supported facts from {sourceArtifacts.length} source artifact(s).</p>
            {sourceArtifacts.length > 1 && <ul aria-label="Imported source artifacts">
              {sourceArtifacts.map((artifact) => <li key={artifact.logical_path}>
                <code>{artifact.logical_path}</code> — {artifact.byte_size} bytes —
                <code> {artifact.content_hash}</code>
              </li>)}
            </ul>}
            {snapshot && <>
              <section aria-label="Propose revised JSON artifact">
                <h4>Propose revised JSON artifact</h4>
                <p>
                  Submit a revised file against this exact base digest. This creates a separate draft;
                  it does not change the active snapshot, approve or publish the revision, or run a build.
                </p>
                {sourceArtifacts.length === 1 ? <>
                <label htmlFor="revision-upload">Revised JSON artifact</label>
                <input
                  id="revision-upload"
                  type="file"
                  accept=".json,application/json"
                  disabled={revisionBusy || importBusy}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void proposeJsonRevision(file);
                  }}
                />
                {revisionBusy && <p role="status">Creating revision draft…</p>}
                {revisionError && <p className="error" role="alert">{revisionError}</p>}
                {revisionProposal && <section aria-label="Revision proposal">
                  <p role="status">
                    Draft <code>{revisionProposal.proposal_id}</code> is pending review;
                    JSON parse passed; build not run.
                  </p>
                  <p>Base <code>{revisionProposal.base_content_hash}</code> → proposed
                    <code> {revisionProposal.revision_content_hash}</code>.</p>
                  <p>Proposed facts: {revisionProposal.proposed_facts.length};
                    they are not part of the active snapshot.</p>
                  <h5>Changed JSON paths</h5>
                  {!revisionProposal.changed_paths.length && <p>No semantic JSON path changes reported.</p>}
                  <ul>{revisionProposal.changed_paths.map((path) =>
                    <li key={path || "(root)"}><code>{path || "(root)"}</code></li>)}</ul>
                  {revisionProposal.changed_paths_truncated
                    && <p>Change-path list capped; additional changes are omitted.</p>}
                  <p>This draft is not approved or published. Re-review, build validation, and simulator testing are required.</p>
                  <button onClick={exportRevisionBundle}>Export revised-artifact draft bundle</button>
                  {bundleError && <p className="error" role="alert">{bundleError}</p>}
                </section>}
                </> : <p>Revision drafts are available only for a single-artifact snapshot.</p>}
              </section>
              <p role="status">Snapshot published: <code>{snapshot.canonical_digest}</code></p>
              <section aria-label="Snapshot change impact">
                <h4>Snapshot change impact</h4>
                <p>
                  Compare project-scoped published fact sets. This does not select tests,
                  invalidate approvals, or track stale assessments.
                </p>
                {snapshotHistory.filter((item) =>
                  item.project_id === projectId && item.id !== snapshot.id && item.status === "published").length
                  === 0 && <p>No earlier published snapshot is available for comparison.</p>}
                {snapshotHistory.some((item) =>
                  item.project_id === projectId && item.id !== snapshot.id && item.status === "published")
                  && <>
                    <label htmlFor="snapshot-diff-base">Compare against</label>
                    <select
                      id="snapshot-diff-base"
                      value={diffBaseSnapshotId}
                      disabled={snapshotDiffBusy}
                      onChange={(event) => {
                        setDiffBaseSnapshotId(event.target.value);
                        setSnapshotDiff(null);
                        setChangeImpact(null);
                        setSnapshotDiffError("");
                      }}
                    >
                      {snapshotHistory.filter((item) =>
                        item.project_id === projectId && item.id !== snapshot.id && item.status === "published")
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.id} — {item.published_at}
                          </option>
                        ))}
                    </select>
                    <button
                      onClick={() => { void compareCurrentSnapshot(); }}
                      disabled={snapshotDiffBusy || !diffBaseSnapshotId}
                    >
                      {snapshotDiffBusy ? "Comparing snapshots…" : "Compare snapshots"}
                    </button>
                  </>}
                {snapshotDiffError && <p className="error" role="alert">{snapshotDiffError}</p>}
                {snapshotDiff && <section aria-label="Snapshot comparison result">
                  <p role="status">
                    Added facts: {snapshotDiff.added_count}; removed facts: {snapshotDiff.removed_count}.
                  </p>
                  <p>Assessment freshness: not tracked. Test selection: not computed.</p>
                  <h5>Added facts</h5>
                  {!snapshotDiff.added_facts.length && <p>None.</p>}
                  <ul>{snapshotDiff.added_facts.map((fact, index) => (
                    <li key={`added-${fact.locator}-${index}`}>
                      <code>{fact.locator}</code> — {fact.predicate}: {fact.subject}
                      {fact.object ? ` → ${fact.object}` : ""}
                    </li>
                  ))}</ul>
                  <h5>Removed facts</h5>
                  {!snapshotDiff.removed_facts.length && <p>None.</p>}
                  <ul>{snapshotDiff.removed_facts.map((fact, index) => (
                    <li key={`removed-${fact.locator}-${index}`}>
                      <code>{fact.locator}</code> — {fact.predicate}: {fact.subject}
                      {fact.object ? ` → ${fact.object}` : ""}
                    </li>
                  ))}</ul>
                  {changeImpact && <section aria-label="Reasoning change impact">
                    <h5>Before and after reasoning</h5>
                    <p>Assessment freshness: {changeImpact.assessment_freshness_status.replaceAll("_", " ")}.</p>
                    <p>Prior assessments marked stale: {changeImpact.stale_assessments.length}.</p>
                    <ul>{changeImpact.stale_assessments.map((item) => (
                      <li key={item.assessment_id}>
                        <code>{item.assessment_id}</code> for <code>{item.snapshot_id}</code>;
                        superseded by <code>{item.superseded_by_snapshot_id}</code>
                      </li>
                    ))}</ul>
                    <h6>Paths before</h6>
                    <ul>{changeImpact.before_paths.map((path) =>
                      <li key={path.id}>{path.id} — {path.status}</li>)}</ul>
                    {!changeImpact.before_paths.length && <p>None.</p>}
                    <h6>Paths after</h6>
                    <ul>{changeImpact.after_paths.map((path) =>
                      <li key={path.id}>{path.id} — {path.status}</li>)}</ul>
                    {!changeImpact.after_paths.length && <p>None.</p>}
                    <h6>Findings before</h6>
                    <ul>{changeImpact.before_findings.map((finding) =>
                      <li key={finding.id}>{finding.id} — {finding.target}</li>)}</ul>
                    {!changeImpact.before_findings.length && <p>None.</p>}
                    <h6>Findings after</h6>
                    <ul>{changeImpact.after_findings.map((finding) =>
                      <li key={finding.id}>{finding.id} — {finding.target}</li>)}</ul>
                    {!changeImpact.after_findings.length && <p>None.</p>}
                    <h5>Fallback test plan</h5>
                    <p>Status: planned, not run. Full fallback suite required.</p>
                    <p>{changeImpact.test_plan.selection_reason}</p>
                    <ul>{changeImpact.test_plan.selected_case_ids.map((id) =>
                      <li key={id}>{id}</li>)}</ul>
                    {!changeImpact.test_plan.selected_case_ids.length && <p>No cases selected.</p>}
                    <p>No tests were executed by this comparison.</p>
                  </section>}
                </section>}
              </section>
              <button onClick={exportCanonicalSnapshot} disabled={exportBusy}>
                {exportBusy ? "Preparing canonical IR..." : "Export canonical IR"}
              </button>
              {exportError && <p className="error" role="alert">{exportError}</p>}
              {assessment && <button onClick={exportAssuranceReport} disabled={reportBusy}>
                {reportBusy ? "Preparing assurance report..." : "Export assurance report"}
              </button>}
              {reportError && <p className="error" role="alert">{reportError}</p>}
              {assessment && <button onClick={exportPrintableHtmlReport}>Export printable HTML</button>}
              {htmlReportError && <p className="error" role="alert">{htmlReportError}</p>}
              {assessment && <p>Open the HTML report and use your browser's Print command to save as PDF.</p>}
              {assessment && <button onClick={exportAssessmentCsv}>Export assessment CSV</button>}
              {assessment && <button onClick={exportAssessmentSarif}>Export SARIF 2.1.0</button>}
              {sarifError && <p className="error" role="alert">{sarifError}</p>}
              {csvError && <p className="error" role="alert">{csvError}</p>}
            </>}
            {assessment && <section aria-label="Assurance overview">
              <h4>Assurance overview</h4>
              <ul>
                <li><strong>Candidate findings:</strong> {assessment.findings.length}</li>
                <li><strong>Risk-state distribution:</strong> {Array.from(riskStateCounts)
                  .sort(([left], [right]) => left.localeCompare(right))
                  .map(([state, count]) => `${state}: ${count}`).join(", ") || "No findings"}</li>
                <li><strong>Paths:</strong> blocked {pathStatusCounts.get("blocked") ?? 0},
                  conditional {pathStatusCounts.get("conditional") ?? 0},
                  supported {pathStatusCounts.get("supported") ?? 0}</li>
                <li><strong>Pending-review obligations:</strong> {pendingReviewCount} of {assessment.obligations.length}</li>
                <li><strong>Coverage flags:</strong> {assessment.coverage_flags.join(", ") || "None reported; not proof of full coverage"}</li>
                <li><strong>Path search:</strong> {assessment.search_complete
                  ? "complete within configured bounds"
                  : "incomplete; configured search bound reached"}</li>
                <li><strong>Freshness across snapshots:</strong> Not tracked; this is the current assessment only.</li>
              </ul>
            </section>}
            {assessment && <section aria-label="Snapshot assurance assessment">
              <h4>Deterministic assessment</h4>
              <p>Assessment <code>{assessment.id}</code> is bound to the published snapshot.</p>
              {aiCapabilitiesError && <p className="error" role="alert">{aiCapabilitiesError}</p>}
              {aiProposalError && <p className="error" role="alert">{aiProposalError}</p>}
              {whatIfError && <p className="error" role="alert">{whatIfError}</p>}
              {!assessment.findings.length && <p>No candidate findings were derived from the available facts.</p>}
              {assessment.findings.map((finding) => (
                <article key={finding.id}>
                  <h5>{finding.title}</h5>
                  <p>{finding.classification} — {finding.disposition}; risk {finding.risk_state}</p>
                  <p>Evidence: {finding.evidence.join(", ") || "none"}</p>
                  <p>Missing evidence: {finding.missing_evidence.join(", ") || "none"}</p>
                  <p>Knowledge entries: {finding.knowledge_entry_ids.join(", ") || "none"}</p>
                  <button
                    onClick={() => previewAuthorizationMitigation(finding)}
                    disabled={whatIfBusy}
                  >
                    {whatIfBusy ? "Evaluating counterfactual..." : "What-if: enforce authorization"}
                  </button>
                  {whatIfResult?.finding_id === finding.id && <section
                    aria-label={`Mitigation what-if for ${finding.id}`}
                  >
                    <p>This is a counterfactual prediction only; evidence and findings are unchanged.</p>
                    <p>Before: {whatIfResult.before.map((path) =>
                      `${path.status}: ${path.nodes.join(" → ")}`).join("; ") || "No path found"}.</p>
                    <p>After: {whatIfResult.after.map((path) =>
                      `${path.status}: ${path.nodes.join(" → ")}`).join("; ") || "No path found"}.</p>
                    <p>Assumptions: {whatIfResult.assumptions.join("; ")}</p>
                    <ul>{whatIfResult.limitations.map((limitation) =>
                      <li key={limitation}>{limitation}</li>)}</ul>
                  </section>}
                  <button
                    onClick={() => draftThreatProposal(finding)}
                    disabled={!aiCapabilities
                      || aiProposalBusy
                      || (aiCapabilities.live_provider && !aiExternalConsent)}
                  >
                    {aiProposalBusy ? "Drafting proposal..." : "Draft AI threat proposal"}
                  </button>
                  {aiProposal?.finding_id === finding.id && <section
                    aria-label={`AI proposal for ${finding.id}`}
                  >
                    <p>
                      {aiProposal.provider_mode === "fixture" ? "Offline fixture" : "Live model"}
                      {" "}proposal from {aiProposal.model} ({aiProposal.prompt_version}); draft only,
                      not an authoritative finding.
                    </p>
                    <h6>{aiProposal.proposal.title}</h6>
                    <p>Target: {aiProposal.proposal.target}</p>
                    <p>Missing evidence: {aiProposal.proposal.missing_evidence.join(", ") || "none stated"}</p>
                  </section>}
                </article>
              ))}
              <h5>Derived validation obligations</h5>
              {!assessment.obligations.length && <p>No validation obligations were derived.</p>}
              {assessment.obligations.map((obligation) => (
                <article key={obligation.id}>
                  <p>{obligation.intended_property} ({obligation.status})</p>
                  <p><strong>Adversarial:</strong> {obligation.adversarial_oracle}</p>
                  <p><strong>Benign:</strong> {obligation.benign_oracle}</p>
                  <p>Source evidence: {obligation.evidence.join(", ") || "none"}</p>
                </article>
              ))}
              <h5>Attack paths</h5>
              {!assessment.paths.length && <p>No external-to-diagnostic route was found.</p>}
              {assessment.paths.map((path) => (
                <article key={path.id}>
                  <p>{path.goal}: {path.nodes.join(" → ")} ({path.status})</p>
                  <p>{path.prerequisites.map((item) => `${item.predicate}=${item.state}`).join("; ")}</p>
                </article>
              ))}
              {assessment.coverage_flags.length > 0 && <p>Coverage: {assessment.coverage_flags.join(", ")}</p>}
              {!assessment.search_complete && <p>Path enumeration reached a configured safety bound.</p>}
            </section>}
            <ul className="fact-list">
              {extraction.facts.map((fact, index) => (
                <li key={`${fact.locator}-${index}`}>
                  <code>{fact.locator}</code> — {fact.predicate}: {fact.subject}
                  {fact.object ? ` → ${fact.object}` : ""} ({fact.evidence_level}, {fact.assertion_kind})
                  {fact.truth_state ? `; knowledge state ${fact.truth_state}` : ""}
                </li>
              ))}
            </ul>
            <section className="architecture-panel" aria-label="Architecture visualizer">
              <h4>Architecture visualizer</h4>
              <p>Components, trust zones, and connections shown here come only from extracted facts.</p>
              <label htmlFor="architecture-search">Search components</label>
              <input
                id="architecture-search"
                type="search"
                value={architectureSearch}
                onChange={(event) => {
                  setArchitectureSearch(event.target.value);
                  setSelectedArchitectureFact(null);
                }}
              />
              <label htmlFor="architecture-zone">Filter by trust zone</label>
              <select
                id="architecture-zone"
                value={architectureZone}
                onChange={(event) => {
                  setArchitectureZone(event.target.value);
                  setSelectedArchitectureFact(null);
                }}
              >
                <option value="all">All trust zones</option>
                {architectureZones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
              </select>
              <p role="status">
                Showing {architectureNodes.length} of {matchingArchitectureNodes.length} matching components
                ({allArchitectureNodes.length} total).
              </p>
              {architectureNodes.length === 0
                ? <p>{allArchitectureNodes.length
                  ? "No components match the current search and trust-zone filters."
                  : "No component facts are available to draw."}</p>
                : <div className="architecture-canvas">
                  <svg
                    viewBox={`0 0 680 ${graphHeight}`}
                    role="group"
                    aria-label="Extracted component and connection graph"
                  >
                    {architectureConnections.map((fact) => {
                      const source = nodeById.get(fact.subject);
                      const target = fact.object ? nodeById.get(fact.object) : undefined;
                      if (!source || !target) return null;
                      return <g
                        key={fact.locator}
                        role="button"
                        tabIndex={0}
                        aria-label={`Connection ${fact.subject} to ${fact.object}; source ${fact.locator}`}
                        aria-pressed={selectedArchitectureFact?.locator === fact.locator}
                        onClick={() => setSelectedArchitectureFact(fact)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedArchitectureFact(fact);
                          }
                        }}
                      >
                        <line
                          x1={source.x}
                          y1={source.y}
                          x2={target.x}
                          y2={target.y}
                          stroke={selectedArchitectureFact?.locator === fact.locator ? "#2563eb" : "#64748b"}
                          strokeWidth="2"
                        />
                        <text
                          x={(source.x + target.x) / 2}
                          y={(source.y + target.y) / 2 - 7}
                          textAnchor="middle"
                        >
                          {fact.subject} → {fact.object}
                        </text>
                      </g>;
                    })}
                    {architectureNodes.map((node) => <g
                      key={node.fact.subject}
                      role="button"
                      tabIndex={0}
                      aria-label={`Component ${node.fact.subject}${node.zone ? ` in trust zone ${node.zone}` : ""}; source ${node.fact.locator}`}
                      aria-pressed={selectedArchitectureFact?.locator === node.fact.locator}
                      onClick={() => setSelectedArchitectureFact(node.fact)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedArchitectureFact(node.fact);
                        }
                      }}
                    >
                      <rect
                        x={node.x - 75}
                        y={node.y - 26}
                        width="150"
                        height="52"
                        rx="8"
                        fill={selectedArchitectureFact?.locator === node.fact.locator ? "#dbeafe" : "#ffffff"}
                        stroke="#475569"
                        strokeWidth="2"
                      />
                      <text x={node.x} y={node.y - 3} textAnchor="middle">{node.fact.subject}</text>
                      <text x={node.x} y={node.y + 15} textAnchor="middle">
                        {node.zone
                          ? `${node.fact.object ?? "type unknown"} / ${node.zone}`
                          : node.fact.object ?? "type unknown"}
                      </text>
                    </g>)}
                  </svg>
                </div>}
              {architectureNodes.length < matchingArchitectureNodes.length
                && <p role="status">
                  Graph view capped at 100 of {matchingArchitectureNodes.length} matching components.
                </p>}
              {connectionsInCurrentView.length > architectureConnections.length
                && <p role="status">
                  Graph view capped at 250 of {connectionsInCurrentView.length} connections in the current view.
                </p>}
              {danglingConnectionCount > 0 && <p role="status">
                {danglingConnectionCount} connection facts have missing component endpoints and are not drawn.
              </p>}
              {selectedArchitectureFact && <article aria-label="Selected architecture evidence">
                <h5>{selectedArchitectureFact.predicate}: {selectedArchitectureFact.subject}</h5>
                {selectedArchitectureFact.object && <p>Object: {selectedArchitectureFact.object}</p>}
                <p>Evidence: {selectedArchitectureFact.evidence_level} / {selectedArchitectureFact.assertion_kind}</p>
                <p>Source: <code>{selectedArchitectureFact.locator}</code></p>
              </article>}
            </section>
          </>}
        </section>
        <div className="grid">
          <article>
            <h3>Fixture dual-oracle scenario</h3>
            <p><strong>Expected adversarial:</strong> Unauthorized request is rejected.</p>
            <p><strong>Expected benign:</strong> Authorized request succeeds.</p>
            <label>Fixture variant
              <select value={variant} onChange={(e) => {
                setVariant(e.target.value);
                setApprovalDigest(null);
                setApprovalError("");
              }}>
                <option value="missing_authorization">Missing authorization</option>
                <option value="block_all">Block all</option>
                <option value="corrected">Corrected enforcement</option>
              </select>
            </label>
            <button onClick={approveSyntheticPlan} disabled={approvalBusy || busy || !snapshot}>
              {approvalBusy ? "Approving..." : "Approve exact test plan"}
            </button>
            {approvalError && <p className="error" role="alert">{approvalError}</p>}
            {approvalDigest
              ? <p role="status">Approved binding: <code>{approvalDigest}</code></p>
              : <p role="status">Execution is blocked until the exact plan is approved.</p>}
            <button className="run" onClick={runDemo} disabled={busy || historyBusy || !approvalDigest}>
              {busy ? "Running..." : "Run synthetic test"}
            </button>
          </article>
          <article className="result">
            <h3>Latest run</h3>
            <p>Logical fixture outcome; not an observation from an ECU or vehicle.</p>
            {error && <p className="error">{error}</p>}
            {!result && <p>No run executed in this view.</p>}
            {result && <>
              <p><code>{result.run_id}</code></p>
              <p>Execution: {result.execution_kind}; approval reference: {result.approval_verification}.</p>
              <dl>
                <dt>Adversarial</dt><dd>{result.adversarial_oracle}</dd>
                <dt>Benign</dt><dd>{result.benign_oracle}</dd>
                <dt>Overall</dt><dd className={result.overall === "PASS" ? "pass" : "fail"}>{result.overall}</dd>
              </dl>
              <ol aria-label="Synthetic simulation trace">
                {result.trace.map((step) => (
                  <li key={step.sequence}>
                    {step.case_id}: {step.decision} ({step.policy})
                  </li>
                ))}
              </ol>
            </>}
          </article>
          <article aria-label="Persisted test run history">
            <h3>Persisted test run history</h3>
            <p>Project-scoped runs retained by the validation service.</p>
            <button onClick={refreshRunHistory} disabled={historyBusy}>
              {historyBusy ? "Loading history..." : "Refresh history"}
            </button>
            {historyError && <p className="error" role="alert">{historyError}</p>}
            {!history.length && !historyError && <p>No persisted runs loaded.</p>}
            {runHistory.map((run) => (
              <article key={run.run_id}>
                <h4><code>{run.run_id}</code></h4>
                <p>Adversarial: {run.adversarial_oracle}; benign: {run.benign_oracle}</p>
                <p>Overall: {run.overall}; approval reference: {run.approval_verification}</p>
              </article>
            ))}
          </article>
        </div>
      </section>
    </main>
  );
}
