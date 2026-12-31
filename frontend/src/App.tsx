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

type RunResult = {
  run_id: string;
  adversarial_oracle: string;
  benign_oracle: string;
  overall: string;
  environment_profile: string;
};

export default function App() {
  const [result, setResult] = useState<RunResult | null>(null);
  const [variant, setVariant] = useState("missing_authorization");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function runDemo() {
    setBusy(true);
    setError("");
    try {
      const run = await postJson<RunResult>("/api/validation/test-runs", {
        plan_digest: "sha256:" + "1".repeat(64),
        approval_digest: "sha256:" + "2".repeat(64),
        snapshot_digest: "sha256:" + "3".repeat(64),
        environment_digest: "sha256:" + "4".repeat(64),
        fixture_variant: variant,
      });
      setResult(run);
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
        <div className="grid">
          <article>
            <h3>Finding F-0001</h3>
            <p className="status">Under investigation</p>
            <p>Potential unauthorized diagnostic access via TCU → Gateway → DiagnosticECU.</p>
            <dl><dt>Authorization</dt><dd>UNKNOWN</dd><dt>Route</dt><dd>SATISFIED</dd></dl>
          </article>
          <article>
            <h3>Approved dual oracle</h3>
            <p><strong>Adversarial:</strong> Unauthorized request is rejected.</p>
            <p><strong>Benign:</strong> Authorized request succeeds.</p>
            <label>Fixture variant
              <select value={variant} onChange={(e) => setVariant(e.target.value)}>
                <option value="missing_authorization">Missing authorization</option>
                <option value="block_all">Block all</option>
                <option value="corrected">Corrected enforcement</option>
              </select>
            </label>
            <button className="run" onClick={runDemo} disabled={busy}>{busy ? "Running..." : "Run synthetic test"}</button>
          </article>
          <article className="result">
            <h3>Latest run</h3>
            {error && <p className="error">{error}</p>}
            {!result && <p>No run executed in this view.</p>}
            {result && <>
              <p><code>{result.run_id}</code></p>
              <dl>
                <dt>Adversarial</dt><dd>{result.adversarial_oracle}</dd>
                <dt>Benign</dt><dd>{result.benign_oracle}</dd>
                <dt>Overall</dt><dd className={result.overall === "PASS" ? "pass" : "fail"}>{result.overall}</dd>
              </dl>
            </>}
          </article>
        </div>
      </section>
    </main>
  );
}
