// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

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
    vi.stubGlobal("fetch", fetchMock);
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
    vi.stubGlobal("fetch", fetchMock);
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

  it("labels the offline fixture and renders the dual oracle", () => {
    render(<App />);
    expect(screen.getByText("Fixture mode")).toBeInTheDocument();
    expect(screen.getByText(/Unauthorized request is rejected/i)).toBeInTheDocument();
    expect(screen.getByText(/Authorized request succeeds/i)).toBeInTheDocument();
    expect(screen.queryByText("Example fixture finding F-0001")).not.toBeInTheDocument();
  });

  it("uploads a JSON artifact, registers it, and publishes extracted facts", async () => {
    const extraction = {
      status: "completed",
      logical_path: "architecture.json",
      content_hash: "a".repeat(64),
      storage_key: `projects/demo-project/${"a".repeat(64)}`,
      byte_size: 20,
      diagnostics: [],
      facts: [{
        predicate: "component_present",
        subject: "TCU",
        object: "ecu",
        locator: "$.components[0]",
        evidence_level: "E3",
        assertion_kind: "static",
      }],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => extraction })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "artifact-1" }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "snapshot-1", canonical_digest: "sha256:published" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "assessment-1",
          snapshot_id: "snapshot-1",
          snapshot_digest: "sha256:published",
          findings: [{
            id: "finding-1",
            classification: "potential_threat",
            disposition: "under_investigation",
            title: "Potential unauthorized diagnostic access",
            risk_state: "UNKNOWN",
            evidence: ["$.connections[0]"],
            missing_evidence: ["authorization_enforced"],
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
            prerequisites: [
              { predicate: "route_reachable", state: "SATISFIED" },
              { predicate: "authorization_enforced", state: "UNKNOWN" },
            ],
          }],
          diagnostics: [],
          coverage_flags: [],
          search_complete: true,
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);

    fireEvent.change(screen.getByLabelText("Engineering artifact"), {
      target: { files: [new File(['{"components":[]}'], "architecture.json", { type: "application/json" })] },
    });

    await waitFor(() => expect(screen.getByRole("heading", {
      name: "Potential unauthorized diagnostic access",
    })).toBeInTheDocument());
    expect(screen.getByText(/authorization_enforced=UNKNOWN/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/artifact/extractions");
    expect(fetchMock.mock.calls[0][1].body).toBeInstanceOf(File);
    expect(fetchMock.mock.calls[3][0]).toBe("/api/reasoning/projects/demo-project/assessments");
    expect(JSON.parse(fetchMock.mock.calls[3][1].body as string)).toEqual({ snapshot_id: "snapshot-1" });
    expect(screen.getByText(/component_present: TCU/i)).toBeInTheDocument();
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
    vi.stubGlobal("fetch", fetchMock);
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
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Refresh history" }));

    expect(await screen.findByText("Overall: FAIL; approval reference: not_verified"))
      .toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/validation/projects/demo-project/test-runs");
  });
});
