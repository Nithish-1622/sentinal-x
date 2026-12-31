# Sentinel-X Verification Record

| Gate | Status | Command | Result |
|---|---|---|---|
| G1 Reproducible build | IN_PROGRESS | `mvn test`, `cargo build`, `npm build`, `uv sync` | Java compile passed; Rust build passed; frontend build passed; Docker blocked by unavailable Linux engine |
| G2 Contracts | IN_PROGRESS | Per-language CI commands | Java 7, Rust 10, Python 2, frontend 1 tests passed locally |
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
- All CI language job commands completed locally: Java 7, Rust 10, Python 2, frontend 1 tests; frontend production build passed.
