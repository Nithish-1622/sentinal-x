# Sentinel-X Implementation Status

Last updated: 2027-01-01
Branch: dev-nith

## Summary

| Area | Status | Evidence |
|---|---|---|
| Repository governance | IN_PROGRESS | Branches, specifications and implementation documents |
| Dependency inventory | IN_PROGRESS | Local tool inventory captured |
| Workspace service | IN_PROGRESS | Validated project create/list, idempotent soft-archive, archived-write protection, JDBC-backed artifact/snapshot records, and digest-checked semantic added/removed fact diffs between project snapshots; reviewer approvals fail closed until identity is authenticated; 11 tests |
| Reasoning service | IN_PROGRESS | Deterministic bounded paths, candidate findings and pending-review obligations derived from digest-checked snapshots; service-owned JDBC persistence, explicit UNKNOWN authorization, append-only snapshot change events and stale-assessment projection, and a versioned, source-attributed diagnostic knowledge subset linked to `AUTO-DIAG-001` findings; 21 tests |
| Artifact service | IN_PROGRESS | 1 MB bounded raw JSON upload, exact-byte SHA-256, project-scoped immutable file store and extraction diagnostics; separate digest-pinned JSON revision drafts with bounded change paths and re-extracted facts; originals are preserved and approval/build remain pending; 14 tests |
| AI service | IN_PROGRESS | Offline fixture remains default; opt-in OpenAI provider uses explicit egress configuration and per-request consent, bounded JSON context, schema-validated draft responses and non-authoritative output; 9 tests pass, live-provider contract is skipped without credentials |
| Validation service | IN_PROGRESS | Allowlisted dual-oracle state machine, deterministic project-scoped IDs, bounded append-only recovery ledger and retrieval API, plus a readiness endpoint that checks append access; approval references explicitly unverified; 15 Rust tests across service, ledger and simulator |
| Frontend | IN_PROGRESS | React project create/list/open, single- and multi-file upload with actual transfer progress, per-file registration, canonical sorted source manifest, source-qualified fact locators, aggregate size/count limits, snapshot publish and reasoning/obligation flow, digest-verified canonical snapshot import/export, snapshot-bound Markdown/HTML/CSV assessment exports, actual-data assurance overview, searchable/trust-zone-filtered extracted-fact architecture graph with evidence selection, fact-level previous-snapshot and reasoning-impact comparison with stale assessment IDs, source-attributed offline knowledge coverage, persistent run history, provider capability label, request-level live consent, draft AI threat proposal, counterfactual authorization-mitigation preview, and single-artifact digest-pinned JSON revision drafts; no static sample findings. New multi-file tests are committed but remain unverified due test-worker memory exhaustion. |
| Synthetic fixture dataset | IN_PROGRESS | Seven-ECU logical topology matches the manifest and three implemented policies; 15–25 independently labeled weaknesses/control cases are unavailable and explicitly marked BLOCKED; no CAN/UDS frame generation |
| Demo/Make automation | IN_PROGRESS | Make targets and PowerShell scripts |
| CI/release verification | IN_PROGRESS | `scripts/test.ps1` passed locally: 78 passed, 1 opt-in live-provider test skipped; Docker/vcan and release gates remain |
| CI failure follow-up | VERIFIED | Python import-path fix passed locked sync + pytest locally and GitHub Actions run 7 |

## Environment inventory

- Java: 25.0.1 environment; project target: Java 21
- Maven: 3.9.11
- Node.js: 22.14.0 (seed requires Node 24; resolve)
- npm: 11.3.0
- Python: 3.13.3 (seed requires 3.14.11; fallback documented)
- uv: 0.14.0 (seed 0.13.9; resolve compatibility)
- Docker: 29.1.3
- Rust/Cargo: 1.101.0; available in `%USERPROFILE%\.cargo\bin` but not on `PATH`
- Clang: unavailable on Windows host

## Release blockers

- Exact OCI image digests and package/security scan results are not yet resolved.
- Linux vcan native execution is unavailable until a suitable Linux runner/profile is available.
- Clang is unavailable on this Windows host; Rust 1.101.0 is installed and verified.
- Research-evaluation dataset is BLOCKED: the fixture has seven ECUs and three implemented behavior variants, but no independently labeled 15–25 weakness/control cases or comparative benchmark results.
- Docker Compose could not start because the Docker Desktop Linux engine was unavailable.
- GNU Make is not installed on this Windows host; PowerShell test/build scripts were invoked directly, so Make recipe execution remains unverified here.
- Compose configuration validates; workspace and reasoning services use separate PostgreSQL databases in Compose and persistent H2 for standalone local runs. Database/role provisioning and live PostgreSQL integration remain unverified.
- Reasoning reads snapshots through the workspace API and verifies the stored payload digest before analysis. HTTP cross-service operation through Compose remains unverified because Docker is unavailable.
- Artifact originals use the `artifact-data` Compose volume (or `data/artifacts/` for standalone runs); cleanup/retention policy and authenticated access are not implemented.
- OIDC/RBAC, trusted project membership checks and production-grade internal service credentials remain unimplemented; Compose host ports are loopback-only.
- Live OpenAI inference is opt-in and was not exercised; the contract test is skipped when provider credentials are absent. AI proposals are not persisted and the service does not independently verify snapshot membership or evidence locators.
- Mitigation what-if currently models only an authorization-state assumption on a statically evidenced diagnostic component. It does not create revised artifacts, run builds/simulation, or establish that a real control exists.
- Cross-language RFC 8785 compatibility for snapshot digests has not been established; the current Java serializer sorts JSON object keys and has deterministic local test vectors only.
