import { useState } from "react";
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

type ExtractionResult = {
  status: string;
  logical_path: string;
  content_hash: string;
  storage_key: string;
  byte_size: number;
  diagnostics: string[];
  facts: ExtractedFact[];
};

type SnapshotResult = {
  id: string;
  canonical_digest: string;
};

type AssessmentResult = {
  id: string;
  snapshot_id: string;
  snapshot_digest: string;
  findings: Array<{
    id: string;
    classification: string;
    disposition: string;
    title: string;
    risk_state: string;
    evidence: string[];
    missing_evidence: string[];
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
    prerequisites: Array<{ predicate: string; state: string }>;
  }>;
  diagnostics: string[];
  coverage_flags: string[];
  search_complete: boolean;
};

export default function App() {
  const [result, setResult] = useState<RunResult | null>(null);
  const [runHistory, setRunHistory] = useState<RunResult[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [variant, setVariant] = useState("missing_authorization");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotResult | null>(null);
  const [assessment, setAssessment] = useState<AssessmentResult | null>(null);

  async function refreshRunHistory() {
    setHistoryBusy(true);
    setHistoryError("");
    try {
      setRunHistory(await getJson<RunResult[]>(
        "/api/validation/projects/demo-project/test-runs",
      ));
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : "Unable to load persisted test runs.");
    } finally {
      setHistoryBusy(false);
    }
  }

  async function importTopology(file: File) {
    setImportBusy(true);
    setImportError("");
    setExtraction(null);
    setSnapshot(null);
    setAssessment(null);
    try {
      if (file.size === 0 || file.size > 1_000_000) {
        throw new Error("Choose a non-empty JSON artifact no larger than 1,000,000 bytes.");
      }
      if (!file.name.toLowerCase().endsWith(".json")
          || (file.type && file.type !== "application/json")) {
        throw new Error("Only application/json files with a .json filename are supported.");
      }

      const response = await fetch("/api/artifact/extractions", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Project-Id": "demo-project",
          "X-Logical-Path": file.name,
          "X-Artifact-Kind": "application/json",
        },
        body: file,
      });
      if (!response.ok) throw new Error(`Extraction request failed: ${response.status}`);
      const extracted = await response.json() as ExtractionResult;
      setExtraction(extracted);
      if (extracted.status !== "completed") {
        setImportError(extracted.diagnostics.join(", ") || "Artifact extraction failed.");
        return;
      }

      await postJson("/api/workspace/projects/demo-project/artifacts", {
        logical_path: extracted.logical_path,
        kind: "application/json",
        content_hash: `sha256:${extracted.content_hash}`,
        storage_key: extracted.storage_key,
        byte_size: extracted.byte_size,
      });
      const published = await postJson<SnapshotResult>(
        "/api/workspace/projects/demo-project/snapshots",
        {
          source_artifact_hash: `sha256:${extracted.content_hash}`,
          facts: extracted.facts,
          coverage_flags: [],
        },
      );
      setSnapshot(published);
      setAssessment(await postJson<AssessmentResult>(
        "/api/reasoning/projects/demo-project/assessments",
        { snapshot_id: published.id },
      ));
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "Unable to complete import and assessment.");
    } finally {
      setImportBusy(false);
    }
  }

  async function runDemo() {
    setBusy(true);
    setError("");
    try {
      const run = await postJson<RunResult>("/api/validation/projects/demo-project/test-runs", {
        plan_digest: "sha256:" + "1".repeat(64),
        approval_digest: "sha256:" + "2".repeat(64),
        snapshot_digest: "sha256:" + "3".repeat(64),
        environment_digest: "sha256:" + "4".repeat(64),
        fixture_variant: variant,
      });
      setResult(run);
      await refreshRunHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to run fixture");
    } finally {
      setBusy(false);
    }
  }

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
        <div className="mode"><strong>Fixture mode</strong><span>Offline AI / logical simulation</span></div>
      </aside>
      <section className="content">
        <header>
          <div><p>Project / demo-project</p><h2>Synthetic Automotive Demo</h2></div>
        </header>
        <div className="banner">Simulation-only. No real ECU, CAN hardware or vehicle operations.</div>
        <section className="import-panel" aria-labelledby="import-title">
          <h3 id="import-title">Import topology JSON</h3>
          <p>Upload a synthetic or authorized JSON topology (maximum 1 MB). Original bytes are stored in the local artifact store.</p>
          <label htmlFor="artifact-upload">Engineering artifact</label>
          <input
            id="artifact-upload"
            type="file"
            accept=".json,application/json"
            disabled={importBusy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importTopology(file);
            }}
          />
          {importBusy && <p role="status">Extracting and publishing…</p>}
          {importError && <p className="error" role="alert">{importError}</p>}
          {extraction && <>
            <p>Artifact SHA-256: <code>{extraction.content_hash}</code> ({extraction.byte_size} bytes)</p>
            <p>Extracted {extraction.facts.length} supported facts from <code>{extraction.logical_path}</code>.</p>
            {snapshot && <p role="status">Snapshot published: <code>{snapshot.canonical_digest}</code></p>}
            {assessment && <section aria-label="Snapshot assurance assessment">
              <h4>Deterministic assessment</h4>
              <p>Assessment <code>{assessment.id}</code> is bound to the published snapshot.</p>
              {!assessment.findings.length && <p>No candidate findings were derived from the available facts.</p>}
              {assessment.findings.map((finding) => (
                <article key={finding.id}>
                  <h5>{finding.title}</h5>
                  <p>{finding.classification} — {finding.disposition}; risk {finding.risk_state}</p>
                  <p>Evidence: {finding.evidence.join(", ") || "none"}</p>
                  <p>Missing evidence: {finding.missing_evidence.join(", ") || "none"}</p>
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
          </>}
        </section>
        <div className="grid">
          <article>
            <h3>Example fixture finding F-0001</h3>
            <p>Static synthetic example; not derived from the uploaded artifact.</p>
            <p className="status">Under investigation</p>
            <p>Potential unauthorized diagnostic access via TCU → Gateway → DiagnosticECU.</p>
            <dl><dt>Authorization</dt><dd>UNKNOWN</dd><dt>Route</dt><dd>SATISFIED</dd></dl>
          </article>
          <article>
            <h3>Fixture dual-oracle scenario</h3>
            <p><strong>Expected adversarial:</strong> Unauthorized request is rejected.</p>
            <p><strong>Expected benign:</strong> Authorized request succeeds.</p>
            <label>Fixture variant
              <select value={variant} onChange={(e) => setVariant(e.target.value)}>
                <option value="missing_authorization">Missing authorization</option>
                <option value="block_all">Block all</option>
                <option value="corrected">Corrected enforcement</option>
              </select>
            </label>
            <button className="run" onClick={runDemo} disabled={busy || historyBusy}>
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
