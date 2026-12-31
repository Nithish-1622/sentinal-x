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
      }],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => extraction })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "artifact-1" }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "snapshot-1", canonical_digest: "sha256:published" }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);

    fireEvent.change(screen.getByLabelText("Engineering artifact"), {
      target: { files: [new File(['{"components":[]}'], "architecture.json", { type: "application/json" })] },
    });

    await waitFor(() => expect(screen.getByText(/Snapshot published/i)).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/artifact/extractions");
    expect(fetchMock.mock.calls[0][1].body).toBeInstanceOf(File);
    expect(screen.getByText(/component_present: TCU/i)).toBeInTheDocument();
  });
});
