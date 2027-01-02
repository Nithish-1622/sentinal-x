# Sentinel-X Studio

Sentinel-X is an evidence-driven, AI-assisted embedded cybersecurity
assessment application. The initial release is simulation-only and targets
synthetic automotive CAN/UDS workflows. It does not provide real-vehicle,
hardware, certification or production penetration-testing claims.

## Repository entry points

- Product requirements: [specs/01-PRODUCT.md](specs/01-PRODUCT.md)
- Technology policy: [specs/02-TECH-STACK.md](specs/02-TECH-STACK.md)
- Engineering design: [specs/03-ENGINEERING-DESIGN.md](specs/03-ENGINEERING-DESIGN.md)
- Implementation status: [docs/implementation/STATUS.md](docs/implementation/STATUS.md)
- Requirement traceability: [docs/implementation/TRACEABILITY.md](docs/implementation/TRACEABILITY.md)
- Verification record: [docs/implementation/VERIFICATION.md](docs/implementation/VERIFICATION.md)

## Local demo

Prerequisites: Git, GNU Make, PowerShell 5.1+ (Windows) or PowerShell 7
(other platforms), JDK 21, Maven 3.9.11, Node 24, Python 3.13/3.14, uv,
Rust 1.101+, Docker Engine and Docker Compose.

```powershell
make doctor
make bootstrap
make build
make up
make demo
```

Open `http://localhost:5173`. The UI explicitly labels offline fixture AI and
logical simulation. It is not a real-CAN or real-vehicle test.
The AI service uses a deterministic offline fixture by default and sends no
provider requests. A hosted OpenAI provider is opt-in: set
`SENTINELX_AI_PROVIDER=openai`, `SENTINELX_EXTERNAL_EGRESS_ENABLED=true`,
`SENTINELX_OPENAI_API_KEY`, and `SENTINELX_OPENAI_MODEL` in an uncommitted
`.env` file. Each live proposal request also requires explicit UI consent
before the selected assessment context is sent outside the service. AI
responses are schema-validated drafts, are not persisted, and never become
authoritative findings.
Published service and infrastructure ports bind to loopback only by default.
The workspace is intentionally configured as `local-demo` and permits UI/API
calls, but reviewer approvals still require an authenticated identity and a
trusted project reviewer membership. Production OIDC deployments configure
`sentinelx.oidc.issuer-uri` and `sentinelx.oidc.audience`; local-demo and OIDC
modes cannot be enabled together. Without either mode, workspace APIs are
deny-by-default.
Synthetic test execution requires an explicit exact test-plan approval bound
to the project, plan, snapshot, and logical-v1 environment digests. Approval
records are rejected as stale or mismatched by the validation service.
The demo workspace can import a JSON topology up to 1 MB. Uploaded bytes are
stored in the project-scoped `artifact-data` volume, while extracted facts,
artifact references and snapshot digests are recorded by the workspace service.
After publication, the reasoning service fetches that immutable workspace
snapshot, derives bounded deterministic paths/findings from static topology
facts, retains UNKNOWN authorization unless implementation evidence exists,
and persists the result in its own database. These are model-based candidate
findings, not validated vulnerabilities or vehicle observations.
The imported-fact view includes a bounded, keyboard-accessible topology graph;
search and trust-zone filters narrow the displayed components, and selecting a
component or connection displays its source locator. Published
snapshots can be exported as a versioned JSON envelope and re-imported for
read-only validation; the browser checks the supported schema and canonical
SHA-256 digest before previewing it. The Markdown assessment export is bound
to the current snapshot and reports actual findings, paths, obligations,
diagnostics and limitations; simulator run observations remain in separate
project run history and are not represented as included in that report.
Findings, paths and obligations can also be exported as a snapshot-bound CSV;
spreadsheet formula-leading values are neutralized in the export.
The printable HTML assessment report is self-contained and escapes imported
text; open it in a browser to print or save as PDF.
The assessment overview summarizes actual finding/risk-state counts, path
statuses, pending-review obligations and coverage flags; cross-snapshot
freshness is explicitly not tracked.
The workspace API can compare two published snapshots in the same project and
return digest-verified added/removed fact sets. The reasoning service re-analyzes
both snapshots; when their canonical digests differ it appends a change event
and reports assessments on the base snapshot as stale without modifying their
immutable results, including when non-fact payload changes have unknown impact.
The UI displays the stale assessment IDs.
For the same comparison, the reasoning API also re-analyzes both snapshots and
returns the before/after paths and findings plus a conservative full synthetic
oracle test plan. The UI labels this plan "planned, not run"; no tests are
executed or approved, and reverse dependency coverage, selective test
justification and approval invalidation are unavailable.
Candidate paths also produce pending-review dual-oracle obligations; no
reviewer identity or approval is inferred by the demo.
The mitigation preview can temporarily assume authorization is satisfied for
a statically evidenced diagnostic component and compare before/after paths.
It is a counterfactual prediction only: it does not revise artifacts, run a
build or simulator, or change stored evidence/findings. Other mitigation
controls and alternatives are not yet modeled.
The artifact API separately accepts a JSON revision draft pinned to a stored
base SHA-256. It preserves the original, stores proposed bytes and a manifest
under a separate key, and returns bounded JSON-pointer changes plus re-extracted
facts. The workspace provides a draft-submission control, but this only
validates JSON syntax; approval, publication, build validation, and simulator
testing are not implemented.
The validation service runs an in-process dual-oracle state machine against
three named synthetic fixtures and returns a deterministic trace. It emits no
CAN/UDS traffic; results are stored in the validation service's append-only
local ledger/Compose volume and can be reloaded from the project-scoped run
history in the UI. Reviewer approval is explicitly marked unverified in this
local demo.
Only the documented JSON topology subset is extracted; other import formats
remain unsupported.
The reasoning service exposes one versioned offline diagnostic-access
knowledge subset. It links STRIDE, EMB3D, CWE, and CAPEC identifiers to an
author-written candidate mapping, with source revisions, terms links,
applicability, mitigation guidance, and evidence limits. The UI labels its
coverage as narrow. It does not import organization packs, resolve conflicts,
or claim complete taxonomy coverage; external descriptions are not bundled.
The bundled synthetic topology contains seven ECUs and is checked against its
manifest. Independent 15–25 weakness/control labels and comparative research
results are not yet available; the research evaluation remains blocked.

Service ports:

- Frontend: `5173`
- Workspace: `8081`
- Reasoning: `8082`
- Artifact: `8083`
- Validation: `8084`
- AI fixture: `8085`
- PostgreSQL host access: `5433` (container port `5432`)
- RabbitMQ AMQP: `5672`, management `15672`

## Required commands

```powershell
make bootstrap
make build
make up
make migrate
make seed
make test
make test-e2e
make demo
make benchmark
make verify
make down
```

`make verify` is a fail-fast aggregate build/test command. Native `vcan` tests
remain an eligible Linux-only profile and are not claimed when unavailable.

## Database and volume backup

With the Compose PostgreSQL, artifact, and validation services running,
`make backup` creates a timestamped backup under `backups/`. It contains
custom-format dumps of the service-owned workspace and reasoning databases,
copies of the artifact and validation data volumes, and a manifest with each
file's byte length and SHA-256 digest. Keep backups outside source control.

Restore requires an explicit backup path:

```powershell
make restore BACKUP_DIRECTORY="E:\sentinal-x\backups\sentinelx-YYYYMMDD-HHMMSS"
```

Restore validates all files and hashes before changing Docker resources, then
creates new, uniquely named databases and volumes. It never overwrites the
active Compose databases or volumes. The resulting resource names are printed
for operator-managed inspection or cleanup. To run a disposable backup/restore
integrity drill, use `make backup-restore-check`; it compares database table
row counts and restored volume file hashes, tests tamper rejection, and removes
only the test resources it created.