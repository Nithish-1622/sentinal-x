# Sentinel-X Requirement Traceability

Statuses: NOT_STARTED / IN_PROGRESS / VERIFIED / BLOCKED.

| Requirement | Status | Implementation / test evidence |
|---|---|---|
| SX-001 Workspace | IN_PROGRESS | Validated project creation/listing, UI open/switch and soft-archive; archived projects retain readable records but reject writes; project membership/auth and PostgreSQL runtime remain incomplete (`services/workspace-service/src/main/java/com/sentinelx/workspace/api/WorkspaceController.java`, `services/workspace-service/src/test/java/com/sentinelx/workspace/api/WorkspaceControllerTest.java`) |
| SX-002 Artifact ingestion | IN_PROGRESS | Raw byte upload capped at 1 MB, project-scoped content-addressed file storage, original-byte hash verification and Compose volume (`services/artifact-service/src/main.rs`, `compose.yaml`); HTTP/OpenAPI contract in `contracts/openapi/artifact.v1.yaml` |
| SX-003 Extraction | IN_PROGRESS | JSON topology component/connection/trust-zone facts with JSONPath-style locators, E3 provenance, declared-control UNKNOWN state, invalid-input diagnostics and exact-byte storage; 10 artifact-service tests |
| SX-004 IR Studio | IN_PROGRESS | Read-only import validates the versioned snapshot envelope, supported fact schema and payload digest; export fetches the immutable project-scoped snapshot, validates project/status and fact structure, verifies SHA-256 against the stored canonical digest, and downloads a versioned JSON envelope; review/edit workflow and version diff remain incomplete (`frontend/src/App.tsx`, `frontend/src/App.test.tsx`) |
| SX-005 Architecture visualizer | IN_PROGRESS | Interactive keyboard-accessible SVG graph renders extracted components, trust-zone labels and known connection facts; selecting a node or edge shows its source locator and evidence level; view bounds at 100 components/250 connections are disclosed; filtering, zoom and model edits remain incomplete (`frontend/src/App.tsx`, `frontend/src/App.test.tsx`) |
| SX-006 Adaptive knowledge | NOT_STARTED | |
| SX-007 Threat identification | IN_PROGRESS | Deterministic `AUTO-DIAG-001` candidate derived from E3 static topology facts in a digest-verified published snapshot; truth state remains UNKNOWN without E3 static authorization evidence (`services/reasoning-service/src/main/java/com/sentinelx/reasoning/domain/DeterministicAssuranceEngine.java`, `AssuranceAssessmentService.java`, related reasoning tests); JSON topology scope only |
| SX-008 Deterministic validation | IN_PROGRESS | In-process state-machine evaluates unauthorized and authorized synthetic operations under three allowlisted policies; returns both oracle outcomes, stable run ID and trace (`simulator/src/lib.rs`, `services/validation-service/src/main.rs`); 9 validation-service and 5 simulator Rust tests; no physical interface or wire-protocol traffic |
| SX-009 Finding and risk workbench | IN_PROGRESS | Snapshot-derived candidate findings and evidence/missing-evidence locators persisted in reasoning-owned JDBC tables and rendered in the upload flow; 12 reasoning tests and 6 frontend tests |
| SX-010 Attack path explorer | IN_PROGRESS | Bounded deterministic external-to-diagnostic route enumeration with cycles, dangling-edge, declared-edge and safety-bound handling; paths persist with prerequisite states and evidence locators; 7 engine tests |
| SX-011 Security obligations | IN_PROGRESS | Derives pending-review dual-oracle obligations from each conditional/supported diagnostic path, preserves source evidence, persists them with the assessment and renders them in the UI; approval endpoint fails closed until an authenticated reviewer identity exists |
| SX-012 Adaptive test generation | IN_PROGRESS | Frontend selects one of three named fixture policies and presents two oracle outcomes; free-form plan generation and approval verification remain unimplemented |
| SX-013 Virtual laboratory | IN_PROGRESS | Deterministic local synthetic state machine with bounded trace, digest/project-bound stable run ID, bounded append-only recovery ledger, project-scoped API and UI history; reviewer approval is explicitly unverified and native vcan remains blocked |
| SX-014 Mitigation studio | NOT_STARTED | |
| SX-015 Redesigned deliverables | NOT_STARTED | |
| SX-016 Incremental re-assurance | NOT_STARTED | |
| SX-017 Copilot | NOT_STARTED | |
| SX-018 Assurance and reports | IN_PROGRESS | Exports a digest-verified canonical snapshot JSON envelope and a Markdown assessment report bound to the current snapshot/assessment, including findings, paths, obligations, diagnostics and explicit simulation limitations; dashboard, HTML/PDF, SARIF, CSV and revised-artifact bundle exports remain incomplete |
| SX-019 Workflow/recovery | NOT_STARTED | |
| SX-020 Security/operations | NOT_STARTED | |
| SX-021 Research evaluation | IN_PROGRESS | Seven-ECU synthetic topology and supported behavior variants are consistency-tested; independent 15–25 weakness/control labels, baselines, metrics and research results remain blocked (`datasets/synthetic-vehicle/manifest.json`, `simulator/src/lib.rs`) |
