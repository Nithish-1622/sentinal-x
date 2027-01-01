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
| Rust/Cargo | 1.101.0 installed; native build blocker | BLOCKED_LOCAL | Toolchain and rustup state are on `D:\rust-toolchains`; `rustc`/`cargo` report 1.101.0. MSVC lacks `link.exe`; MinGW 6.3.1 and the modern llvm-mingw UCRT bundle could not provide a compatible Rust GNU link environment. Workspace tests remain unverified locally. |
| LLVM/Clang | Not installed | BLOCKED | Technical-spec candidate is 21.1.8; needed for native C/C++ integration validation, not routine AI-service work |
| GNU Make | Not installed | DEFERRED | User authorized PowerShell scripts for local verification; Make entry points remain unverified |
| Docker / Compose | 29.4.3 / v5.1.3 host | BLOCKED_RUNTIME | Versions observed; Docker Desktop Linux engine is unavailable |
| Linux vcan | Not available on Windows host | BLOCKED_RUNTIME | Requires a suitable isolated Linux runner and actual vcan integration test |
| Spring Boot | 4.2.1 | VERIFIED_RESOLVED | Both Java service Maven test modules resolved dependencies and passed in the current environment; export of effective dependency inventory remains outstanding |
| JGraphT | 1.5.2 | VERIFIED_RESOLVED | Exact version in reasoning-service POM; Java tests passed |
| React | 19.2.0 | VERIFIED_LOCKED | `frontend/package-lock.json`; `npm ci` succeeded |
| Vite / Vitest | 8.4.6 / 5.1.2 | VERIFIED_LOCKED | Exact direct versions in `frontend/package.json` and lockfile; build and tests passed |
| OpenAI Python SDK | 3.77.0 | VERIFIED_LOCKED | `services/ai-service/pyproject.toml` and `uv.lock`; live-provider request remains opt-in and unverified |
| Frontend npm audit | 0 vulnerabilities | VERIFIED_HOST | Reported by `npm ci` on 2027-01-02; does not replace full repository or container scans |
| OCI images / SBOM | Not resolved | IN_PROGRESS | Exact image digests, complete inventory, licenses, checksums and security scans remain outstanding |
