# Sentinel-X Verification Record

| Gate | Status | Command | Result |
|---|---|---|---|
| G1 Reproducible build | IN_PROGRESS | `mvn test`, `cargo build`, `npm build`, `uv sync` | Java compile passed; Rust build passed; frontend build passed; Docker blocked by unavailable Linux engine |
| G2 Contracts | IN_PROGRESS | `powershell -NoProfile -File scripts/test.ps1` | 38 distinct tests passed: Java 19, Rust 15, Python 2, frontend 2; frontend production build passed |
| G3 Evidence | IN_PROGRESS | `mvn -f services/reasoning-service/pom.xml test` | Assessment input is fetched from the workspace snapshot API, digest checked, provenance locators retained, and results persisted; no authorization assumption is promoted to implementation evidence |
| G4 Ingestion | IN_PROGRESS | `cargo test --workspace --locked` | JSON hash, malformed input and topology fact tests |
| G5 Reasoning | IN_PROGRESS | `mvn -f services/reasoning-service/pom.xml test` | 12 reasoning tests passed, including three-valued logic, static-vs-declared fact handling, bounded routes and H2 persistence; live cross-service/PostgreSQL test remains blocked by Docker |
| G6 Validation | IN_PROGRESS | `cargo test --workspace --locked` | SHA-256 binding, missing approval, corrected/block-all/missing-authorization variants |
| G7 Mitigation | NOT_STARTED | | |
| G8 Change impact | NOT_STARTED | | |
| G9 Distribution | NOT_STARTED | | |
| G10 UI | NOT_STARTED | | |
| G11 Research | NOT_STARTED | | |
| G12 Security | NOT_STARTED | | |

## CI failure follow-up

- PR #1 Python job failed during collection with `ModuleNotFoundError: No module named 'sentinelx_ai'`.
- Root cause: pytest was invoked from `services/ai-service` without the source-layout import path.
- Fix: configure pytest `pythonpath = ["src"]` in the project configuration.
- Local reproduction of CI commands: `uv sync --locked` followed by `uv run pytest -q` — 2 passed.
- All service tests completed locally: Java 10, Rust 14, Python 2, frontend 2 tests; frontend production build passed.
- Workspace JDBC persistence and snapshot tests: 7 passed, including Spring context SQL initialization; Java reactor: `mvn -f services/java/pom.xml test` — 10 passed.
- Workspace API, snapshot retrieval and schema tests: `mvn -f services/workspace-service/pom.xml test` — 7 passed.
- Reasoning analysis, persistence and controller tests: `mvn -f services/reasoning-service/pom.xml test` — 12 passed.
- Artifact upload/extraction/storage tests: `cargo test --workspace --locked` — 15 total Rust tests passed (10 artifact, 5 validation); formatter check passed for `artifact-service`.
- Frontend upload-and-assessment flow: `npm test` — 2 passed; `npm run build` passed. Locked Python service tests: 2 passed.
- Complete local test script: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1` — all suites passed. Compose syntax: `docker compose config -q` — passed; container startup and PostgreSQL integration remain unverified because Docker's Linux engine is unavailable.
- Compose syntax validation: `docker compose config -q` — passed; container startup and PostgreSQL integration remain unverified because Docker is unavailable.
