# Resolved Dependency Inventory

This file is maintained as evidence, not as an upstream lock. Values marked
`HOST` are observed local tools; values marked `SEED` are candidates from the
approved technical specification and must remain untrusted until resolved.
Repository runtime selections and deviations are recorded in
[ADR 0001](../architecture/adr/0001-runtime-version-alignment.md).

| Component | Selected / observed | Status | Source / verification |
|---|---|---|---|
| Java | Oracle JDK 21.0.9 host | VERIFIED_HOST | `java -version`; Java tests passed on JDK 21. CI uses Temurin JDK 21, so distribution parity is not verified |
| Maven | 3.9.11 host | VERIFIED_HOST | `mvn --version`; Maven wrapper is absent |
| Node.js | 24.11.1 host | IN_PROGRESS | `node --version`; Node 24 major matches CI, exact supported patch not selected |
| npm | 11.6.2 host | IN_PROGRESS | `npm --version`; bundled version observed, `packageManager` is not pinned |
| Python | 3.13.14 host | VERIFIED_HOST | `.python-version` selects 3.13; `uv sync --locked` and AI tests passed on 3.13.14. Technical-spec seed 3.14.11 remains unverified for release |
| uv | 0.14.0 host | VERIFIED_LOCKED | Matches `.github/workflows/ci.yml` and the AI Dockerfile; `uv sync --locked` passed. This selected repository pin supersedes technical-spec seed 0.13.9 |
| Rust/Cargo | 1.101.0; MSVC verified | VERIFIED_LOCAL | Rustup home is `E:\rust-toolchains\rustup`; `rustc`/`cargo` report 1.101.0. Visual Studio 2022 Build Tools remain at `D:\Tools\VS2022` and provide `link.exe`; locked workspace tests passed under MSVC. |
| LLVM/Clang | Not installed | BLOCKED | Technical-spec candidate is 21.1.8; needed for native C/C++ integration validation, not routine AI-service work |
| GNU Make | Not installed; provisioning stalled | BLOCKED_LOCAL | GNU Make 3.81 winget installer stalled and `make` did not register on PATH; PowerShell scripts are verified directly |
| Docker / Compose | 29.4.3 / v5.1.3 host | VERIFIED_LOCAL | Docker Desktop Linux engine built and ran the complete Compose stack with PostgreSQL 18.7 and RabbitMQ 4.4.2; PostgreSQL persistence, restart recovery, and workspace-to-reasoning HTTP flow passed. OCI image digests/security scans remain unresolved. |
| Linux vcan | Not available on Windows host | BLOCKED_RUNTIME | Requires a suitable isolated Linux runner and actual vcan integration test |
| Spring Boot | 4.2.1 | VERIFIED_RESOLVED | Both Java service Maven test modules resolved dependencies and passed in the current environment; export of effective dependency inventory remains outstanding |
| JGraphT | 1.5.2 | VERIFIED_RESOLVED | Exact version in reasoning-service POM; Java tests passed |
| React | 19.2.0 | VERIFIED_LOCKED | `frontend/package-lock.json`; `npm ci` succeeded |
| Vite / Vitest | 8.4.6 / 5.1.2 | VERIFIED_LOCKED | Exact direct versions in `frontend/package.json` and lockfile; build and tests passed |
| OpenAI Python SDK | 3.77.0 | VERIFIED_LOCKED | `services/ai-service/pyproject.toml` and `uv.lock`; live-provider request remains opt-in and unverified |
| Frontend npm audit | 0 vulnerabilities | VERIFIED_HOST | Reported by `npm ci` on 2027-01-02; does not replace full repository or container scans |
| OCI images / SBOM | Not resolved | IN_PROGRESS | Exact image digests, complete inventory, licenses, checksums and security scans remain outstanding |
