# Sentinel-X Implementation Status

Last updated: 2027-01-02
Branch: dev-R (based on origin/main at b806204)

## Summary

| Area | Status | Evidence |
|---|---|---|
| Repository governance | IN_PROGRESS | Branches, specifications and implementation documents |
| Dependency inventory | IN_PROGRESS | Local tool inventory captured |
| Workspace service | IN_PROGRESS | Validated project create/list, idempotent soft-archive, archived-write protection, JDBC-backed artifact/snapshot records, digest-checked semantic added/removed fact diffs, explicit OIDC resource-server configuration, trusted project-membership administration and reviewer approvals with exact plan/snapshot/environment digests, H2/PostgreSQL lowercase API row normalization, and no unauthenticated approval persistence; 15 tests |
| Reasoning service | IN_PROGRESS | Deterministic bounded paths, candidate findings and pending-review obligations derived from digest-checked snapshots; service-owned JDBC persistence, explicit UNKNOWN authorization, append-only snapshot change events and stale-assessment projection, append-only finding disposition/risk/assignee reviews, and a versioned, source-attributed diagnostic knowledge subset; 22 tests |
| Artifact service | IN_PROGRESS | 1 MB bounded JSON/YAML/Markdown/C/C++/ARXML-subset upload, exact-byte SHA-256, project-scoped immutable file store and extraction diagnostics; separate digest-pinned JSON revision drafts with bounded change paths and re-extracted facts; approval/build status and immutable publication gates preserve originals; 17 tests |
| AI service | IN_PROGRESS | Offline fixture remains default; opt-in OpenAI provider uses explicit egress configuration and per-request consent, bounded JSON context, known credential-like field names are rejected before live egress, and draft responses remain schema-validated/non-authoritative. Fact proposals cannot assert satisfied/unsatisfied controls without evidence; 18 tests pass, live-provider contract is skipped without credentials |
| Validation service | IN_PROGRESS | Allowlisted dual-oracle state machine, deterministic project-scoped IDs, bounded append-only recovery ledger and retrieval/retry/cancel API, exact Workspace approval verification when configured, plus readiness endpoint; 12 validation tests and 34 Rust tests across artifact/simulator/validation |
| Frontend | IN_PROGRESS | React project create/list/open, multi-format upload with kind inference and actual transfer progress, per-file registration, canonical sorted source manifest, source-qualified fact locators, aggregate size/count limits, snapshot publish and reasoning/obligation flow, digest-verified canonical snapshot import/export, snapshot-bound Markdown/HTML/CSV/SARIF assessment exports, exact approval-gated test execution, actual-data assurance overview, searchable/trust-zone-filtered extracted-fact architecture graph with evidence selection, fact-level previous-snapshot and reasoning-impact comparison with stale assessment IDs, source-attributed offline knowledge coverage, persistent run history, provider capability label, request-level live consent, draft AI threat proposal, counterfactual authorization-mitigation preview, and single-artifact digest-pinned JSON revision drafts; no static sample findings. Current frontend suite passes 10 tests and the production build passes; browser E2E and full accessibility verification remain incomplete. |
| Synthetic fixture dataset | IN_PROGRESS | Seven-ECU logical topology matches the manifest and three implemented policies; 15–25 independently labeled weaknesses/control cases are unavailable and explicitly marked BLOCKED; no CAN/UDS frame generation |
| Demo/Make automation | IN_PROGRESS | PowerShell standalone fallback, Docker Compose fallback, live endpoint demo, and populated Compose database backup/isolated restore integrity drill verified; Make remains unprovisioned |
| CI/release verification | IN_PROGRESS | CI covers Java/Rust/Python/frontend/Playwright/Compose/secret checks. Aggregate host suite passes locally; complete Compose stack, separate PostgreSQL databases, snapshot-to-assessment flow and service-restart persistence passed. Native vcan, live OIDC/OpenAI and full release scans remain unverified |
| CI failure follow-up | VERIFIED | Python import-path fix passed locked sync + pytest locally and GitHub Actions run 7 |

## Environment inventory

- Java: Oracle JDK 21.0.9; local Java tests passed, but CI uses Temurin JDK 21, so distribution parity is not verified.
- Maven: 3.9.11 installed globally; a Maven wrapper is not present.
- Node.js: 24.11.1; npm: 11.6.2. The Node 24 major matches CI, but the exact supported patch is not selected.
- Python: 3.13.14; `.python-version` selects 3.13 and the locked AI environment sync and tests pass on this version. The technical-spec 3.14.11 seed remains a release compatibility item.
- uv: 0.14.0 installed and verified; it matches CI and the AI Dockerfile, and `uv sync --locked` passed. This repository pin supersedes the technical-spec seed 0.13.9.
- Rust/Cargo: rustc/cargo 1.101.0 are verified with Rustup home at `E:\rust-toolchains\rustup`; Visual Studio 2022 Build Tools remain at `D:\Tools\VS2022`. Cargo's shared registry/cache remains under the user profile. Repository and CI pin is 1.101.0, superseding the technical-spec seed 1.100.0.
- LLVM/Clang: not found; technical-spec candidate is 21.1.8 and is needed for native C/C++ integration work.
- GNU Make: not found; winget GNU Make 3.81 provisioning stalled and did not register `make` on PATH. Local verification uses PowerShell scripts.
- Docker: 29.4.3; Compose: v5.1.3. Docker Desktop WSL2 engine is working after C: space was freed (about 127 GB available at verification). Full Compose images built and all services started. PostgreSQL host access is mapped to 5433 to avoid the separate local PostgreSQL service on 5432; Docker Desktop's 29.67 GB data VHDX remains on C:.
- Host: Windows 11; Linux vcan requires a separate suitable Linux runner.

## Release blockers

- Exact OCI image digests and full package/security scan results are not yet resolved. The frontend lockfile install audit reported zero vulnerabilities.
- Rust/Cargo 1.101.0 is verified locally under MSVC and Rustup is now on E:. Docker Compose/PostgreSQL integration passed locally; Linux vcan remains blocked on a suitable Linux runner.
- The AI service is verified on Python 3.13.14 with uv 0.14.0 and the locked environment; Python 3.14.11 compatibility remains unverified for the release baseline.
- Local Java verification used Oracle JDK 21.0.9 rather than CI's Temurin JDK 21; this is recorded as a toolchain parity limitation, not a local test failure.
- GNU Make remains unprovisioned: the GNU Make 3.81 winget installer stalled and `make` is not on PATH; use PowerShell scripts for local checks. The Compose backup/restore drill passed directly through PowerShell, but Make recipes remain unverified. Clang 21.1.8 is only needed for native C/C++ integration work.
- Linux vcan native execution is unavailable on this Windows host; provision a suitable isolated Linux runner/profile.
- Research-evaluation dataset is BLOCKED: the fixture has seven ECUs and three implemented behavior variants, but no independently labeled 15–25 weakness/control cases or comparative benchmark results.
- Full Docker image build and Compose startup passed after free space was restored. The PostgreSQL 18.7 init script initially failed because Windows CRLF broke its `/bin/sh` shebang; it is now LF-normalized and `.gitattributes` preserves LF. The manually completed initialization created workspace/reasoning databases with distinct owner roles; the service stack then started healthy.
- GNU Make is not installed on this Windows host; PowerShell scripts were invoked directly, so Make recipe execution remains unverified here.
- Compose configuration validates; workspace and reasoning services use separate PostgreSQL databases/roles in Compose and persistent H2 for standalone local runs. A live Compose check published a digest-bound workspace snapshot, fetched it through the reasoning service, persisted one assessment/finding/obligation, and confirmed those records survived service restarts. The Windows PostgreSQL service is not used by Compose.
- A populated Compose backup/restore drill passed: workspace/reasoning database dumps restored to fresh isolated databases with matching row counts; artifact/validation volume file hashes matched; and a tampered dump was rejected before any restore resources were created. The artifact volume was empty and the validation ledger contained only its zero-byte file at drill time; this does not demonstrate recovery of populated artifact or validation-volume records.
- Reasoning reads snapshots through the workspace API and verifies the stored payload digest before analysis. Live HTTP cross-service operation through Compose is verified; production service-to-service authentication remains unimplemented.
- Artifact originals use the `artifact-data` Compose volume (or `data/artifacts/` for standalone runs); cleanup/retention policy and authenticated access are not implemented.
- Live OIDC issuer/audience integration and role provisioning remain unverified; workspace now has trusted project-membership checks and a JWT resource-server configuration, with explicit local-demo and deny-without-OIDC modes. Production-grade internal service credentials remain unimplemented; Compose host ports are loopback-only.
- Live OpenAI inference is opt-in and was not exercised; the contract test is skipped when provider credentials are absent. AI proposals are not persisted and the service does not independently verify snapshot membership or evidence locators.
- Mitigation what-if currently models only an authorization-state assumption on a statically evidenced diagnostic component. It does not create revised artifacts, run builds/simulation, or establish that a real control exists.
- Cross-language RFC 8785 compatibility for snapshot digests has not been established; the current Java serializer sorts JSON object keys and has deterministic local test vectors only.
