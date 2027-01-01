// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import App from "./App";

async function sha256(value: string) {
  const digest = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Blob did not produce text."));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read blob."));
    reader.readAsText(blob);
  });
}

const fixtureCapabilities = {
  provider_mode: "fixture",
  live_provider: false,
  external_egress_enabled: false,
  external_consent_required: false,
  model: "offline-fixture-v1",
  label: "Fixture mode",
};

function installFetchMock(
  fetchMock: (input: RequestInfo | URL, init?: RequestInit) => unknown,
  capabilities: typeof fixtureCapabilities | Record<string, unknown> = fixtureCapabilities,
) {
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    if (input === "/api/ai/capabilities") {
      return Promise.resolve({ ok: true, json: async () => capabilities });
    }
    return init === undefined ? fetchMock(input) : fetchMock(input, init);
  }));
}

class UploadXhrMock {
  static responseBody: unknown;
  static responseBodies: unknown[] = [];
  static instances: UploadXhrMock[] = [];
  static latest: UploadXhrMock | null = null;

  readonly headers = new Map<string, string>();
  readonly listeners = new Map<string, EventListener>();
  readonly responseBody: unknown;
  readonly upload = {
    addEventListener: (_type: string, listener: (event: ProgressEvent) => void) => {
      this.progressListener = listener;
    },
  };
  readonly open = vi.fn();
  readonly setRequestHeader = vi.fn((name: string, value: string) => {
    this.headers.set(name, value);
  });
  readonly addEventListener = vi.fn((type: string, listener: EventListener) => {
    this.listeners.set(type, listener);
  });
  readonly send = vi.fn((body: XMLHttpRequestBodyInit) => {
    this.body = body;
    this.progressListener?.({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent);
    window.setTimeout(() => {
      this.responseText = JSON.stringify(this.responseBody);
      this.listeners.get("load")?.(new Event("load"));
    }, 25);
  });
  status = 201;
  responseText = "";
  body: XMLHttpRequestBodyInit | null = null;
  private progressListener: ((event: ProgressEvent) => void) | null = null;

  constructor() {
    this.responseBody = UploadXhrMock.responseBodies[UploadXhrMock.instances.length]
      ?? UploadXhrMock.responseBody;
    UploadXhrMock.instances.push(this);
    UploadXhrMock.latest = this;
  }
}

function installUploadMock(responseBody: unknown | unknown[]): () => UploadXhrMock | null {
  UploadXhrMock.responseBody = Array.isArray(responseBody) ? undefined : responseBody;
  UploadXhrMock.responseBodies = Array.isArray(responseBody) ? responseBody : [];
  UploadXhrMock.instances = [];
  UploadXhrMock.latest = null;
  vi.stubGlobal("XMLHttpRequest", UploadXhrMock);
  return () => UploadXhrMock.latest;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Sentinel-X Studio", () => {
  it("loads and opens projects from the workspace API", async () => {
    const project = {
      id: "project-2",
      name: "Customer Fleet",
      domain: "automotive",
      scope: "fleet A",
    };
    const run = {
      run_id: "RUN-project-isolation",
      adversarial_oracle: "PASS",
      benign_oracle: "PASS",
      overall: "PASS",
      environment_profile: "logical-v1",
      execution_kind: "synthetic_state_machine",
      approval_verification: "not_verified",
      trace: [],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => run })
      .mockResolvedValueOnce({ ok: true, json: async () => [run] })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: "demo-project", name: "Synthetic Automotive Demo", domain: "automotive", scope: "" },
          project,
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ...project, archived_at: "2027-01-01T00:00:00Z" }),
      });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Run synthetic test" }));
    expect(await screen.findAllByText("RUN-project-isolation")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Refresh projects" }));
    await screen.findByRole("option", { name: "Customer Fleet" });
    fireEvent.change(screen.getByLabelText("Open project"), {
      target: { value: "project-2" },
    });

    expect(screen.getByText("Project / project-2")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Customer Fleet" })).toBeInTheDocument();
    expect(screen.queryByText("RUN-project-isolation")).not.toBeInTheDocument();
    expect(screen.getByText("No run executed in this view.")).toBeInTheDocument();
    expect(fetchMock.mock.calls[2][0]).toBe("/api/workspace/projects");

    fireEvent.click(screen.getByRole("button", { name: "Archive current project" }));
    expect(await screen.findByText("Project / demo-project")).toBeInTheDocument();
    expect(fetchMock.mock.calls[3][0]).toBe("/api/workspace/projects/project-2/archive");
    expect(fetchMock.mock.calls[3][1].method).toBe("POST");
  });

  it("creates and opens a project from the workspace API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "new-project-id",
        name: "New Project",
        domain: "automotive",
        scope: "",
      }),
    });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.change(screen.getByLabelText("New project name"), {
      target: { value: "  New Project  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));

    expect(await screen.findByText("Project / new-project-id")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/workspace/projects");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      name: "New Project",
      domain: "automotive",
      scope: "",
    });
  });

  it("labels the offline fixture and renders the dual oracle", async () => {
    installFetchMock(vi.fn());
    render(<App />);
    expect(await screen.findByText("Fixture mode")).toBeInTheDocument();
    expect(screen.getByText(/Unauthorized request is rejected/i)).toBeInTheDocument();
    expect(screen.getByText(/Authorized request succeeds/i)).toBeInTheDocument();
    expect(screen.queryByText("Example fixture finding F-0001")).not.toBeInTheDocument();
  });

  it("loads the versioned offline knowledge references with disclosed scope", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        pack_id: "sentinelx.automotive-diagnostics",
        version: "1.0.0",
        title: "Automotive diagnostic access — offline reference subset",
        coverage: "one offline mapping linked to the synthetic diagnostic-access rule",
        source_policy: "Reference identifiers and links only.",
        sources: [{
          source_id: "CWE-306",
          taxonomy: "CWE",
          title: "Missing Authentication for Critical Functionality",
          uri: "https://cwe.mitre.org/data/definitions/306.html",
          revision: "CWE 5.1",
          terms_uri: "https://cwe.mitre.org/about/termsofuse.html",
          license_note: "Reference only.",
        }],
        entries: [{
          entry_id: "SX-KNOWLEDGE-DIAG-AUTH-001",
          kind: "candidate_mapping",
          title: "Unauthenticated diagnostic access",
          summary: "Unknown authorization needs evidence.",
          applicability: ["Diagnostic route exists."],
          rule_ids: ["AUTO-DIAG-001"],
          taxonomy_refs: ["CWE-306"],
          mitigation_refs: ["EMB3D-MID-018"],
          mitigation_pattern: "Test both authorization oracles.",
          evidence_limit: "Mapping is not proof.",
        }],
      }),
    });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Load offline knowledge pack" }));

    const details = await screen.findByRole("region", { name: "Knowledge pack details" });
    expect(details).toHaveTextContent("Version 1.0.0");
    expect(details).toHaveTextContent("one offline mapping linked to the synthetic diagnostic-access rule");
    expect(details).toHaveTextContent("AUTO-DIAG-001");
    expect(details).toHaveTextContent("CWE-306");
    expect(details).toHaveTextContent("Mapping is not proof.");
    expect(fetchMock.mock.calls[0][0])
      .toBe("/api/reasoning/knowledge/packs/sentinelx.automotive-diagnostics");
  });

  it("publishes multi-file imports with a deterministic source manifest and qualified fact locators", async () => {
    const fileA = new File(['{"components":[]}'], "a.json", { type: "application/json" });
    const fileB = new File(['{"components":[]}'], "b.json", { type: "application/json" });
    const hashA = "a".repeat(64);
    const hashB = "b".repeat(64);
    const extraction = (file: File, hash: string, subject: string) => ({
      status: "completed",
      logical_path: file.name,
      content_hash: hash,
      storage_key: `projects/demo-project/${hash}`,
      byte_size: file.size,
      diagnostics: [],
      facts: [{
        assertion_kind: "static",
        evidence_level: "E3",
        locator: "$.components[0]",
        object: "ecu",
        predicate: "component_present",
        subject,
      }],
    });
    const getUploadRequest = installUploadMock([
      extraction(fileB, hashB, "B"),
      extraction(fileA, hashA, "A"),
    ]);
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path.endsWith("/artifacts") && init?.method === "POST") {
        return Promise.resolve({ ok: true, json: async () => ({ id: "artifact" }) });
      }
      if (path.endsWith("/snapshots") && init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: "snapshot-multi", canonical_digest: "sha256:published" }),
        });
      }
      if (path.endsWith("/assessments")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: "assessment-multi",
            snapshot_id: "snapshot-multi",
            findings: [],
            obligations: [],
            paths: [],
            coverage_flags: [],
            search_complete: true,
          }),
        });
      }
      if (path.endsWith("/snapshots")) {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
    });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.change(screen.getByLabelText("Engineering artifact"), {
      target: { files: [fileB, fileA] },
    });

    expect(await screen.findByText("75% uploaded")).toBeInTheDocument();
    expect(await screen.findByText("Extracted 2 supported facts from 2 source artifact(s)."))
      .toBeInTheDocument();
    expect(screen.getByText("a.json::$.components[0]")).toBeInTheDocument();
    expect(screen.getByText("b.json::$.components[0]")).toBeInTheDocument();
    expect(screen.getByText("Revision drafts are available only for a single-artifact snapshot."))
      .toBeInTheDocument();

    const uploadRequests = UploadXhrMock.instances;
    expect(uploadRequests.map((request) => request.headers.get("X-Logical-Path")))
      .toEqual(["b.json", "a.json"]);
    const registerRequests = fetchMock.mock.calls.filter(([input, init]) =>
      String(input).endsWith("/artifacts") && init?.method === "POST");
    expect(registerRequests).toHaveLength(2);
    const snapshotRequest = fetchMock.mock.calls.find(([input, init]) =>
      String(input).endsWith("/snapshots") && init?.method === "POST");
    expect(snapshotRequest).toBeDefined();
    const publishedPayload = JSON.parse(snapshotRequest?.[1]?.body as string);
    const expectedManifest = [
      { logical_path: "a.json", content_hash: `sha256:${hashA}`, byte_size: fileA.size },
      { logical_path: "b.json", content_hash: `sha256:${hashB}`, byte_size: fileB.size },
    ];
    expect(publishedPayload.source_artifacts).toEqual(expectedManifest);
    expect(publishedPayload.facts.map((fact: { locator: string }) => fact.locator))
      .toEqual(["a.json::$.components[0]", "b.json::$.components[0]"]);
    const canonicalManifest = JSON.stringify(expectedManifest.map((artifact) => ({
      byte_size: artifact.byte_size,
      content_hash: artifact.content_hash,
      logical_path: artifact.logical_path,
    })));
    expect(publishedPayload.source_artifact_hash).toBe(`sha256:${await sha256(canonicalManifest)}`);
    expect(getUploadRequest()?.headers.get("X-Project-Id")).toBe("demo-project");
  });

  it("rejects duplicate logical filenames before uploading any artifact", async () => {
    const getUploadRequest = installUploadMock({});
    installFetchMock(vi.fn());
    render(<App />);
    fireEvent.change(screen.getByLabelText("Engineering artifact"), {
      target: {
        files: [
          new File(["{}"], "topology.json", { type: "application/json" }),
          new File(["{}"], "TOPOLOGY.JSON", { type: "application/json" }),
        ],
      },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("duplicate logical filenames");
    expect(getUploadRequest()).toBeNull();
  });

  it("labels live inference and asks for explicit external-processing consent", async () => {
    const fetchMock = vi.fn();
    installFetchMock(fetchMock, {
      ...fixtureCapabilities,
      provider_mode: "openai",
      live_provider: true,
      external_egress_enabled: true,
      external_consent_required: true,
      model: "configured-model",
      label: "Live OpenAI provider",
    });
    render(<App />);

    expect(await screen.findByText("Live OpenAI provider")).toBeInTheDocument();
    expect(screen.getByText(/External model: configured-model/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("uploads, publishes, drafts revisions, and exports a digest-verified canonical snapshot", async () => {
    const uploadedFile = new File(['{"components":[]}'], "architecture.json", {
      type: "application/json",
    });
    const extractedFacts = [{
      assertion_kind: "static",
      evidence_level: "E3",
      locator: "$.components[0]",
      object: "ecu",
      predicate: "component_present",
      subject: "TCU",
    }, {
      assertion_kind: "static",
      evidence_level: "E3",
      locator: "$.components[1]",
      object: "ecu",
      predicate: "component_present",
      subject: "DiagnosticECU",
    }, {
      assertion_kind: "static",
      evidence_level: "E3",
      locator: "$.components[0].trust_zone",
      object: "external_connected",
      predicate: "trust_zone",
      subject: "TCU",
    }, {
      assertion_kind: "static",
      evidence_level: "E3",
      locator: "$.components[1].trust_zone",
      object: "diagnostic",
      predicate: "trust_zone",
      subject: "DiagnosticECU",
    }, {
      assertion_kind: "static",
      evidence_level: "E3",
      locator: "$.connections[0]",
      object: "DiagnosticECU",
      predicate: "communicates_with",
      subject: "TCU",
    }];
    const extraction = {
      status: "completed",
      logical_path: "architecture.json",
      content_hash: "a".repeat(64),
      storage_key: `projects/demo-project/${"a".repeat(64)}`,
      byte_size: uploadedFile.size,
      diagnostics: [],
      facts: extractedFacts,
    };
    const snapshotPayload = JSON.stringify({
      coverage_flags: [],
      facts: extractedFacts,
      source_artifact_hash: `sha256:${"a".repeat(64)}`,
    });
    const snapshotDigest = `sha256:${await sha256(snapshotPayload)}`;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "artifact-1" }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "snapshot-1",
          schema_version: "1.0",
          canonical_digest: "sha256:published",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "assessment-1",
          snapshot_id: "snapshot-1",
          snapshot_digest: "sha256:published",
          findings: [{
            id: "finding-1",
            target: "DiagnosticECU",
            classification: "potential_threat",
            disposition: "under_investigation",
            title: '=1+1, "formula"',
            risk_state: "UNKNOWN",
            evidence: ["$.connections[0]"],
            missing_evidence: ["authorization_enforced"],
            knowledge_entry_ids: ["SX-KNOWLEDGE-DIAG-AUTH-001"],
          }],
          obligations: [{
            id: "obligation-1",
            intended_property: "Protected diagnostic operations require authorization",
            adversarial_oracle: "unauthorized request rejected",
            benign_oracle: "authorized request succeeds",
            status: "pending_review",
            evidence: ["$.connections[0]"],
          }],
          paths: [{
            id: "path-1",
            goal: "External access to diagnostic operations",
            status: "conditional",
            nodes: ["TCU", "DiagnosticECU"],
            evidence: ["$.connections[0]"],
            prerequisites: [
              { predicate: "route_reachable", state: "SATISFIED" },
              { predicate: "authorization_enforced", state: "UNKNOWN" },
            ],
          }],
          diagnostics: ["<script>unsafe()</script>"],
          coverage_flags: [],
          search_complete: true,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: "snapshot-old",
            project_id: "demo-project",
            schema_version: "1.0",
            canonical_digest: "sha256:base",
            snapshot_payload: "{}",
            status: "published",
            published_at: "2026-12-31T00:00:00Z",
          },
          {
            id: "snapshot-1",
            project_id: "demo-project",
            schema_version: "1.0",
            canonical_digest: "sha256:published",
            snapshot_payload: snapshotPayload,
            status: "published",
            published_at: "2027-01-01T00:00:00Z",
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          project_id: "demo-project",
          base_snapshot_id: "snapshot-old",
          base_snapshot_digest: "sha256:base",
          current_snapshot_id: "snapshot-1",
          current_snapshot_digest: "sha256:published",
          added_facts: [extractedFacts[4]],
          removed_facts: [],
          added_count: 1,
          removed_count: 0,
          test_selection_status: "not_computed",
          stale_assessment_status: "not_tracked",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          project_id: "demo-project",
          base_snapshot_id: "snapshot-old",
          base_snapshot_digest: "sha256:base",
          current_snapshot_id: "snapshot-1",
          current_snapshot_digest: "sha256:published",
          before_paths: [{ id: "path-before", status: "conditional" }],
          after_paths: [{ id: "path-after", status: "blocked" }],
          before_findings: [{ id: "finding-before", target: "DiagnosticECU" }],
          after_findings: [],
          assessment_freshness_status: "stale",
          stale_assessments: [{
            assessment_id: "assessment-old",
            snapshot_id: "snapshot-old",
            snapshot_digest: "sha256:base",
            status: "stale",
            superseded_by_snapshot_id: "snapshot-1",
            superseded_by_snapshot_digest: "sha256:published",
            detected_at: "2027-01-01T00:00:00Z",
          }],
          test_plan: {
            status: "planned_not_run",
            full_fallback_required: true,
            selected_case_ids: ["unauthorized_protected_operation"],
            skipped_case_ids: [],
            selection_reason: "Dependency coverage is not available.",
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "proposal-1",
          provider_mode: "fixture",
          model: "offline-fixture-v1",
          prompt_version: "fixture-v1",
          kind: "threat",
          proposal: {
            title: "Potential unauthorized diagnostic access",
            target: "DiagnosticECU",
            missing_evidence: ["authorization evidence"],
          },
          authoritative: false,
          review_required: true,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          project_id: "demo-project",
          snapshot_id: "snapshot-1",
          snapshot_digest: "sha256:published",
          counterfactual_only: true,
          assumptions: ["authorization_enforced for DiagnosticECU is SATISFIED"],
          before: [{
            id: "path-1",
            goal: "External access to diagnostic operations",
            status: "conditional",
            nodes: ["TCU", "DiagnosticECU"],
            evidence: ["$.connections[0]"],
            prerequisites: [],
            search_complete: true,
          }],
          after: [{
            id: "path-1",
            goal: "External access to diagnostic operations",
            status: "blocked",
            nodes: ["TCU", "DiagnosticECU"],
            evidence: ["$.connections[0]"],
            prerequisites: [],
            search_complete: true,
          }],
          limitations: ["No revised artifact, build, or simulator run was executed."],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "snapshot-1",
          project_id: "demo-project",
          schema_version: "1.0",
          canonical_digest: snapshotDigest,
          snapshot_payload: snapshotPayload,
          status: "published",
          published_at: "2027-01-01T00:00:00Z",
        }),
      });
      const getUploadRequest = installUploadMock(extraction);
    const createdBlobs: Blob[] = [];
    const createObjectUrl = vi.fn((blob: Blob) => {
      createdBlobs.push(blob);
      return "blob:canonical-ir";
    });
    const revokeObjectUrl = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: createObjectUrl,
      revokeObjectURL: revokeObjectUrl,
    });
    let downloadName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.change(screen.getByLabelText("Engineering artifact"), {
      target: { files: [uploadedFile] },
    });

    expect(await screen.findByText("50% uploaded")).toBeInTheDocument();
    const uploadRequest = getUploadRequest();
    expect(uploadRequest?.open).toHaveBeenCalledWith("POST", "/api/artifact/extractions");
    expect(uploadRequest?.headers.get("X-Project-Id")).toBe("demo-project");
    expect(uploadRequest?.headers.get("X-Logical-Path")).toBe("architecture.json");
    expect(uploadRequest?.body).toBeInstanceOf(File);
    await waitFor(() => expect(screen.getByRole("heading", {
      name: '=1+1, "formula"',
    })).toBeInTheDocument());
    expect(screen.getByText(/authorization_enforced=UNKNOWN/)).toBeInTheDocument();
    const assuranceOverview = screen.getByRole("region", { name: "Assurance overview" });
    expect(assuranceOverview).toHaveTextContent("Candidate findings: 1");
    expect(assuranceOverview).toHaveTextContent("UNKNOWN: 1");
    expect(assuranceOverview).toHaveTextContent("conditional 1");
    expect(assuranceOverview).toHaveTextContent("Pending-review obligations: 1 of 1");
    expect(assuranceOverview).toHaveTextContent("Freshness across snapshots: Not tracked");
    expect(screen.getByText("Knowledge entries: SX-KNOWLEDGE-DIAG-AUTH-001")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/workspace/projects/demo-project/artifacts");
    expect(fetchMock.mock.calls[2][0]).toBe("/api/reasoning/projects/demo-project/assessments");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body as string)).toEqual({ snapshot_id: "snapshot-1" });
    expect(fetchMock.mock.calls[3][0]).toBe("/api/workspace/projects/demo-project/snapshots");
    expect(screen.getByText(/component_present: TCU/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Compare snapshots" }));
    const snapshotDiffRegion = await screen.findByRole("region", { name: "Snapshot comparison result" });
    expect(snapshotDiffRegion).toHaveTextContent("Added facts: 1; removed facts: 0");
    expect(snapshotDiffRegion).toHaveTextContent("Assessment freshness: not tracked. Test selection: not computed.");
    expect(fetchMock.mock.calls[4][0]).toBe("/api/workspace/projects/demo-project/snapshot-diffs");
    expect(JSON.parse(fetchMock.mock.calls[4][1].body as string)).toEqual({
      base_snapshot_id: "snapshot-old",
      current_snapshot_id: "snapshot-1",
    });
    const changeImpactRegion = await screen.findByRole("region", { name: "Reasoning change impact" });
    expect(changeImpactRegion).toHaveTextContent("path-before — conditional");
    expect(changeImpactRegion).toHaveTextContent("Assessment freshness: stale.");
    expect(changeImpactRegion).toHaveTextContent("Prior assessments marked stale: 1.");
    expect(changeImpactRegion).toHaveTextContent("assessment-old");
    expect(changeImpactRegion).toHaveTextContent("path-after — blocked");
    expect(changeImpactRegion).toHaveTextContent("finding-before — DiagnosticECU");
    expect(changeImpactRegion).toHaveTextContent("Status: planned, not run.");
    expect(changeImpactRegion).toHaveTextContent("Dependency coverage is not available.");
    expect(fetchMock.mock.calls[5][0]).toBe("/api/reasoning/projects/demo-project/change-impact");
    expect(JSON.parse(fetchMock.mock.calls[5][1].body as string)).toEqual({
      base_snapshot_id: "snapshot-old",
      current_snapshot_id: "snapshot-1",
    });
    fireEvent.click(screen.getByRole("button", { name: "Draft AI threat proposal" }));
    expect(await screen.findByRole("region", { name: "AI proposal for finding-1" }))
      .toHaveTextContent("draft only");
    const aiRequest = fetchMock.mock.calls[6];
    expect(aiRequest[0]).toBe("/api/ai/projects/demo-project/ai/proposals");
    expect(JSON.parse(aiRequest[1].body as string)).toMatchObject({
      kind: "threat",
      project_id: "demo-project",
      snapshot_id: "snapshot-1",
      allow_external_processing: false,
      context: {
        finding: {
          id: "finding-1",
          target: "DiagnosticECU",
          evidence: ["$.connections[0]"],
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "What-if: enforce authorization" }));
    expect(await screen.findByRole("region", { name: "Mitigation what-if for finding-1" }))
      .toHaveTextContent("counterfactual prediction only");
    const whatIfRequest = fetchMock.mock.calls[7];
    expect(whatIfRequest[0]).toBe("/api/reasoning/projects/demo-project/what-if");
    expect(JSON.parse(whatIfRequest[1].body as string)).toEqual({
      snapshot_id: "snapshot-1",
      authorization_overrides: [{ target: "DiagnosticECU", state: "SATISFIED" }],
    });
    const trustZoneFilter = screen.getByLabelText("Filter by trust zone");
    fireEvent.change(trustZoneFilter, { target: { value: "diagnostic" } });
    expect(screen.getByRole("button", {
      name: /Component DiagnosticECU in trust zone diagnostic/,
    })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Component TCU in trust zone/ })).not.toBeInTheDocument();
    fireEvent.change(trustZoneFilter, { target: { value: "all" } });
    const componentSearch = screen.getByLabelText("Search components");
    fireEvent.change(componentSearch, { target: { value: "tcu" } });
    expect(screen.getByRole("button", { name: /Component TCU in trust zone external_connected/ }))
      .toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Component DiagnosticECU in trust zone/ })).not.toBeInTheDocument();
    fireEvent.change(componentSearch, { target: { value: "" } });
    fireEvent.keyDown(screen.getByRole("button", {
      name: "Connection TCU to DiagnosticECU; source $.connections[0]",
    }), { key: "Enter" });
    expect(screen.getByRole("article", { name: "Selected architecture evidence" }))
      .toHaveTextContent("$.connections[0]");

    fireEvent.click(screen.getByRole("button", { name: "Export canonical IR" }));
    await waitFor(() => expect(downloadName).toBe("sentinelx-snapshot-snapshot-1.json"));
    expect(fetchMock.mock.calls[8][0])
      .toBe("/api/workspace/projects/demo-project/snapshots/snapshot-1");
    expect(createObjectUrl).toHaveBeenCalledWith(expect.objectContaining({
      type: "application/json",
      size: expect.any(Number),
    }));
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:canonical-ir");

    fireEvent.click(screen.getByRole("button", { name: "Export assessment CSV" }));
    await waitFor(() => expect(downloadName).toBe("sentinelx-assessment-assessment-1.csv"));
    const csv = await readBlobText(createdBlobs[1]);
    expect(csv).toContain('"\'=1+1, ""formula"""');
    expect(csv).toContain('"sha256:published"');
    expect(csv).toContain('"finding-1"');
    expect(csv).toContain("knowledge_entry_ids");
    expect(csv).toContain("SX-KNOWLEDGE-DIAG-AUTH-001");
    expect(csv).toContain('"path-1"');
    expect(csv).toContain('"obligation-1"');

    fireEvent.click(screen.getByRole("button", { name: "Export printable HTML" }));
    await waitFor(() => expect(downloadName).toBe("sentinelx-assurance-assessment-1.html"));
    const html = await readBlobText(createdBlobs[2]);
    expect(html).toContain("&lt;script&gt;unsafe()&lt;/script&gt;");
    expect(html).toContain("Knowledge entries: SX-KNOWLEDGE-DIAG-AUTH-001");
    expect(html).not.toContain("<script>unsafe()</script>");
    expect(html).toContain("browser's Print command");

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: "snapshot-1",
        project_id: "demo-project",
        schema_version: "1.0",
        canonical_digest: `sha256:${"0".repeat(64)}`,
        snapshot_payload: snapshotPayload,
        status: "published",
        published_at: "2027-01-01T00:00:00Z",
      }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Export canonical IR" }));
    expect(await screen.findByRole("alert"))
      .toHaveTextContent("The stored snapshot payload does not match its canonical digest.");
    expect(createObjectUrl).toHaveBeenCalledTimes(3);

    const snapshotEnvelope = {
      schema_version: "1.0",
      project_id: "demo-project",
      snapshot_id: "snapshot-1",
      canonical_digest: snapshotDigest,
      published_at: "2027-01-01T00:00:00Z",
      payload: JSON.parse(snapshotPayload),
    };
    fireEvent.change(screen.getByLabelText("Canonical IR JSON export"), {
      target: {
        files: [new File([JSON.stringify(snapshotEnvelope)], "snapshot.json", {
          type: "application/json",
        })],
      },
    });
    expect(await screen.findByRole("region", { name: "Imported snapshot preview" }))
      .toHaveTextContent("Validated read-only snapshot");

    fireEvent.change(screen.getByLabelText("Canonical IR JSON export"), {
      target: {
        files: [new File([JSON.stringify({
          ...snapshotEnvelope,
          canonical_digest: `sha256:${"0".repeat(64)}`,
        })], "tampered.json", { type: "application/json" })],
      },
    });
    expect(await screen.findByText("The imported snapshot payload does not match its canonical digest."))
      .toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Imported snapshot preview" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Export assurance report" }));
    await waitFor(() => expect(downloadName).toBe("sentinelx-assurance-assessment-1.md"));
    expect(createObjectUrl).toHaveBeenNthCalledWith(4, expect.objectContaining({
      type: "text/markdown",
      size: expect.any(Number),
    }));
    expect(await readBlobText(createdBlobs[3]))
      .toContain("- Knowledge entries: SX-KNOWLEDGE-DIAG-AUTH-001");

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        proposal_id: "revision-1",
        status: "draft",
        approval_status: "pending_review",
        parse_status: "passed",
        build_status: "not_run",
        logical_path: "architecture.json",
        base_content_hash: "a".repeat(64),
        revision_content_hash: "b".repeat(64),
        storage_key: "proposals/demo-project/base/revision/content",
        manifest_storage_key: "proposals/demo-project/base/revision/manifest.json",
        byte_size: 42,
        changed_paths: ["/components/0/trust_zone"],
        changed_paths_truncated: false,
        proposed_facts: extractedFacts,
      }),
    });
    fireEvent.change(screen.getByLabelText("Revised JSON artifact"), {
      target: {
        files: [new File(['{"components":[]}'], "architecture-revised.json", {
          type: "application/json",
        })],
      },
    });
    const revisionRegion = await screen.findByRole("region", { name: "Revision proposal" });
    expect(revisionRegion).toHaveTextContent("pending review");
    expect(revisionRegion).toHaveTextContent("JSON parse passed; build not run");
    expect(revisionRegion).toHaveTextContent("/components/0/trust_zone");
    expect(revisionRegion).toHaveTextContent("not part of the active snapshot");
    const revisionRequest = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
    expect(revisionRequest[0]).toBe("/api/artifact/revisions");
    expect(revisionRequest[1].headers).toMatchObject({
      "X-Project-Id": "demo-project",
      "X-Logical-Path": "architecture.json",
      "X-Base-Content-Hash": "a".repeat(64),
      "X-Artifact-Kind": "application/json",
    });
    expect(revisionRequest[1].body).toBeInstanceOf(File);
  });

  it("runs only the synthetic state-machine fixture and discloses unverified approval", async () => {
    const run = {
      run_id: "RUN-0123456789abcdef01234567",
      adversarial_oracle: "PASS",
      benign_oracle: "PASS",
      overall: "PASS",
      environment_profile: "logical-v1",
      execution_kind: "synthetic_state_machine",
      approval_verification: "not_verified",
      trace: [{
        sequence: 1,
        case_id: "unauthorized_protected_operation",
        policy: "require_authorization_fixture",
        decision: "REJECTED",
      }],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => run,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [run],
      });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Run synthetic test" }));

    await waitFor(() => expect(
      screen.getAllByText(/approval reference: not_verified/i),
    ).toHaveLength(2));
    expect(screen.getByText(/unauthorized_protected_operation: REJECTED/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText(/RUN-0123456789abcdef01234567/)).toHaveLength(2));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/validation/projects/demo-project/test-runs");
    expect(JSON.parse(options.body as string).fixture_variant).toBe("missing_authorization");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/validation/projects/demo-project/test-runs");
    expect(fetchMock.mock.calls[1][1]).toBeUndefined();
  });

  it("loads persisted project run history on request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{
        run_id: "RUN-previous",
        adversarial_oracle: "PASS",
        benign_oracle: "FAIL",
        overall: "FAIL",
        approval_verification: "not_verified",
      }],
    });
    installFetchMock(fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Refresh history" }));

    expect(await screen.findByText("Overall: FAIL; approval reference: not_verified"))
      .toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/validation/projects/demo-project/test-runs");
  });
});
