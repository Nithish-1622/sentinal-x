# Sentinel-X Verification Record

| Gate | Status | Command | Result |
|---|---|---|---|
| G1 Reproducible build | IN_PROGRESS | `mvn test`, `cargo build`, `npm build`, `uv sync` | Java compile passed; Rust build passed; frontend build passed; Docker blocked by unavailable Linux engine |
| G2 Contracts | IN_PROGRESS | Per-language locked tests/build commands | Java 10, Rust 14, Python 2, frontend 2 tests passed locally (28 total) |
| G3 Evidence | IN_PROGRESS | reasoning demo endpoint | UNKNOWN evidence state retained and exposed |
| G4 Ingestion | IN_PROGRESS | `cargo test --workspace --locked` | JSON hash, malformed input and topology fact tests |
| G5 Reasoning | NOT_STARTED | | |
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
- Artifact upload/extraction/storage tests: `cargo test --locked --workspace` — 14 total Rust tests passed (9 artifact, 5 validation); formatter check passed for `artifact-service`.
- Frontend upload flow: `npm test` — 2 passed; `npm run build` passed. Locked Python service tests: 2 passed.
- Compose syntax validation: `docker compose config -q` — passed; container startup and PostgreSQL integration remain unverified because Docker is unavailable.
