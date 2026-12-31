// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Sentinel-X Studio", () => {
  it("labels the offline fixture and renders the dual oracle", () => {
    render(<App />);
    expect(screen.getByText("Fixture mode")).toBeInTheDocument();
    expect(screen.getByText(/Unauthorized request is rejected/i)).toBeInTheDocument();
    expect(screen.getByText(/Authorized request succeeds/i)).toBeInTheDocument();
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
});
