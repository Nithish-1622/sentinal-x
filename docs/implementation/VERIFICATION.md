# Sentinel-X Verification Record

| Gate | Status | Command | Result |
|---|---|---|---|
| G1 Reproducible build | IN_PROGRESS | Java package, locked Rust release build, frontend production build | Java and Rust package builds passed; frontend production build passed; Docker image builds and PostgreSQL runtime remain blocked by unavailable Linux engine |
| G2 Contracts | IN_PROGRESS | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test.ps1` | Latest full local run passed: 67 tests, 0 failures/errors, 1 opt-in live-provider test skipped. Container-backed and Linux-only contracts remain unverified. |
| G3 Evidence | IN_PROGRESS | `mvn -f services/reasoning-service/pom.xml test` | Assessment input is fetched from the workspace snapshot API, digest checked, provenance locators retained, and results persisted; no authorization assumption is promoted to implementation evidence |
| G4 Ingestion | IN_PROGRESS | `cargo test --workspace --locked` | JSON hash, malformed input, topology fact, stale-base rejection, draft persistence, original preservation and revision diff tests |
| G5 Reasoning | IN_PROGRESS | `mvn -f services/reasoning-service/pom.xml test`; local HTTP probe | 21 reasoning tests cover three-valued logic, static-vs-declared facts, bounded routes, pending-review obligation persistence, knowledge-linked findings and H2 storage; offline knowledge endpoints were probed at runtime; live cross-service/PostgreSQL test remains blocked by Docker |
| G6 Validation | IN_PROGRESS | `cargo test --workspace --locked` | Allowlisted fixtures, project-scoped handler/list/get behavior, readiness checks, malformed-input errors, append/reopen idempotency and partial-tail recovery; approval reference deliberately reported `not_verified` |
| G7 Mitigation | IN_PROGRESS | `mvn -f services/java/pom.xml -pl :reasoning-service -DforkCount=0 test`; `cargo test --locked -p artifact-service`; `Push-Location frontend; npm test; npm run build` | Authorization what-if remains non-persistent. The artifact API and frontend now support digest-pinned JSON revision drafts, preserve the original, report bounded changed paths and re-extract proposed facts; authenticated approval/publication and build/simulator validation remain incomplete. |
| G8 Change impact | IN_PROGRESS | `mvn -f services/java/pom.xml -pl :workspace-service -Dtest=WorkspaceControllerTest -DforkCount=0 test`; `mvn -f services/java/pom.xml -pl :reasoning-service test`; `Push-Location frontend; npm test; npm run build` | Workspace returns digest-checked fact diffs; reasoning appends change events when snapshot digests differ and exposes persisted freshness without altering immutable results. UI displays stale assessment IDs; the conservative full plan remains `planned_not_run`. Reverse dependencies, selective test justification, actual fallback execution, and approval invalidation remain unimplemented. |
| G9 Distribution | NOT_STARTED | | |
| G10 UI | IN_PROGRESS | `Push-Location frontend; npm test; npm run build` | Component tests cover project workflows, measured upload progress/assessment, actual-data assurance overview, snapshot import/export and comparison, Markdown/printable HTML/CSV exports, graph search/trust-zone filters and evidence selection, revision draft submission, persisted run history, AI provider/proposal UX and counterfactual mitigation preview; browser E2E and full accessibility verification remain incomplete |
| G11 Research | IN_PROGRESS | `cargo test --workspace --locked` | Synthetic topology and manifest consistency is tested; independent weakness/control ground truth and comparative evaluation remain blocked |
| G12 Security | NOT_STARTED | | |

## Previous CI failure follow-up

- PR #1 Python job failed during collection with `ModuleNotFoundError: No module named 'sentinelx_ai'`.
- Root cause: pytest was invoked from `services/ai-service` without the source-layout import path.
- Fix: configure pytest `pythonpath = ["src"]` in the project configuration.
- Local reproduction of the then-current CI commands: `uv sync --locked` followed by `uv run pytest -q` — 2 passed.

## Current local checks

- Before the approval-gate change, `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1` — 52 tests passed: Java 21, Rust 23, frontend 6, Python 2; no failures or skips.
- Post-change `mvn -f services/java/pom.xml -pl :workspace-service -Dtest=WorkspaceControllerTest -DforkCount=0 test` — 7 passed, 0 failures/errors/skips.
- Post-change full Java suite with `-DforkCount=0` — workspace-service completed; reasoning-service could not finish because the constrained JVM raised `OutOfMemoryError: Metaspace`. No assertion failure was reported; combined regression status remains unverified pending available memory.
- Post-change frontend `npm test` — 6 passed, including snapshot import/export, digest-tampering rejection, architecture evidence selection and assessment report export.
- Post-change frontend `npm run build` — TypeScript check and Vite production build passed.
- GitHub Actions run #27 passed for commit `775150f` (canonical snapshot import), and run #28 passed for commit `0126444` (architecture visualizer).
- GitHub Actions run #29 passed for commit `b38b0af` (7-ECU dataset and consistency test), and run #30 passed for commit `83a9187` (Markdown assessment report).
- `cargo fmt --check` — passed; `cargo test --workspace --locked` — 24 passed (artifact 10, simulator 5, validation 9).
- `mvn -f services/java/pom.xml package -DskipTests` — both Java service jars packaged.
- `cargo build --release --locked -p artifact-service -p validation-service` — passed; changed Rust package formatting check passed.
- `docker compose config -q` — passed. Container startup, Docker image builds, PostgreSQL integration and actual workspace-to-reasoning HTTP flow remain unverified because the Docker Linux engine is unavailable.
- From `frontend`: `npm test` — 7 passed; `npm run build` — TypeScript check and Vite production build passed. Tests include fixture/live provider status, unchecked external-processing consent, and a non-authoritative fixture proposal request.
- From `services/ai-service`: `uv run --locked pytest -q` — 9 passed, 1 skipped. The skip is the opt-in live-provider contract test because provider credentials were not configured; mocked provider and no-egress/consent behavior passed.
- `docker compose config -q` — passed after AI provider environment configuration; service/image startup remains unverified because the Docker Linux engine is unavailable.
- `mvn -f services/java/pom.xml -pl :reasoning-service -DforkCount=0 test` — 15 passed, 0 failures/errors/skips, including counterfactual non-persistence, invalid-target rejection, and engine behavior.
- From `frontend`: `npm test` — 7 passed; `npm run build` — TypeScript check and Vite production build passed with the mitigation preview flow.
- From `frontend`: `npm test` — 7 passed; `npm run build` — TypeScript check and Vite production build passed with snapshot-bound CSV export and formula-cell neutralization.
- From `frontend`: `npm test` — 7 passed; `npm run build` — TypeScript check and Vite production build passed with accessible graph search and trust-zone filtering.
- From `frontend`: `npm test` — 7 passed; `npm run build` — TypeScript check and Vite production build passed with printable HTML report generation; an imported diagnostic containing `<script>` is verified escaped in exported HTML.
- From `frontend`: `npm test` — 7 passed; `npm run build` — TypeScript check and Vite production build passed with assessment overview counts verified against finding, path, obligation, and risk-state fixture data.
- Latest `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test.ps1` — exit code 0; Java 32 passed (workspace 11, reasoning 21), Rust 28 passed (artifact 14, simulator 5, validation 9), frontend 8 passed, Python 9 passed and 1 opt-in live-provider test skipped: 77 passed, 0 failures, 1 skipped. `npm run build` passed in the same script. Cargo emitted an existing unused `serde_json` dependency warning; Java emitted JDK/Mockito instrumentation deprecation warnings.
- Snapshot reasoning-impact increment: `mvn -f services/reasoning-service/pom.xml test` — 17 passed including route delegation and non-persistence checks; focused frontend test — 7 passed; `npm run build` — TypeScript and Vite passed. Full `scripts\test.ps1` — 72 passed, 0 failures, 1 opt-in provider test skipped.
- Stale-assessment increment: `mvn -f services/reasoning-service/pom.xml test` — 20 passed; full `scripts\test.ps1` — 75 passed, 0 failures, 1 opt-in live-provider test skipped; frontend build passed.
- SX-006 offline knowledge subset: reasoning tests — 21 passed; frontend tests — 8 passed; TypeScript and Vite production build passed. Full `scripts\test.ps1` — 77 passed, 0 failures, 1 opt-in live-provider test skipped. The pack is reference-only and disclosed as incomplete; this is not a full adaptive knowledge system.
- SX-006 runtime probe: `mvn -f services/reasoning-service/pom.xml spring-boot:run` with an in-memory H2 URL; `GET /api/v1/knowledge/packs` and `GET /api/v1/knowledge/packs/sentinelx.automotive-diagnostics` both returned 200, with the detail response linking `AUTO-DIAG-001`. Added an explicit `RestClient.Builder` bean after the first runtime attempt exposed the pre-existing missing-bean startup failure.
- SX-019 validation readiness: `cargo test --workspace --locked` covers ready and unavailable ledger states; async jobs, cancellation/retry and cross-service recovery are still not implemented.
- Multi-file ingestion increment (commit `3920a9d`): `git diff --check` passed before commit; focused frontend tests initially exposed a missing test fixture field, which was corrected. Subsequent Vitest and frontend build attempts terminated with Node/V8 out-of-memory errors; the user interrupted a further resource-heavy test attempt. The new multi-file tests and production build are therefore UNVERIFIED. Full repository tests were not rerun. Do not treat this increment as test-passing until rerun under adequate memory.
- CI frontend regression fix: test fixture reported a hard-coded 20-byte extraction for a 17-byte uploaded file, correctly rejected by upload response validation. Fixture now derives byte_size from the actual File. `npx vitest run src/App.test.tsx --pool=threads --maxWorkers=1 --no-file-parallelism -t 'uploads, publishes, drafts revisions'` — 1 passed, 9 skipped by test-name filter.
