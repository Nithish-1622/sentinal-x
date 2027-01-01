# Resolved Dependency Inventory

This file is maintained as evidence, not as an upstream lock. Values marked
`HOST` are observed local tools; values marked `SEED` are candidates from the
approved technical specification and must remain untrusted until resolved.

| Component | Selected / observed | Status | Source / verification |
|---|---|---|---|
| Java | Oracle JDK 21.0.9 host | IN_PROGRESS | `java -version`; Java 21 target matches, but Temurin distribution and exact selected security patch are unresolved |
| Maven | 3.9.11 host | VERIFIED_HOST | `mvn --version`; Maven wrapper is absent |
| Node.js | 24.11.1 host | IN_PROGRESS | `node --version`; Node 24 major matches CI, exact supported patch not selected |
| npm | 11.6.2 host | IN_PROGRESS | `npm --version`; bundled version observed, `packageManager` is not pinned |
| Python | 3.13.14 host | IN_PROGRESS | `python --version`; `.python-version` says 3.13; technical baseline is 3.14.11 absent a tested fallback decision |
| uv | Not installed | BLOCKED | Technical-spec seed is 0.13.9; `.github/workflows/ci.yml` pins 0.14.0. Reconcile this mismatch before locked Python checks |
| Rust/Cargo | Not installed or on PATH | BLOCKED | Repository `rust-toolchain.toml` pins 1.101.0 |
| LLVM/Clang | Not installed | BLOCKED | Technical-spec candidate is 21.1.8; needed for C/C++ integration validation |
| GNU Make | Not installed | BLOCKED | Required `make` entry points cannot be exercised on this host |
| Docker / Compose | 29.4.3 / v5.1.3 host | BLOCKED_RUNTIME | Versions observed; Docker Desktop Linux engine is unavailable |
| Linux vcan | Not available on Windows host | BLOCKED_RUNTIME | Requires a suitable isolated Linux runner and actual vcan integration test |
| Spring Boot | 4.2.1 | VERIFIED_RESOLVED | Both Java service Maven test modules resolved dependencies and passed in the current environment; export of effective dependency inventory remains outstanding |
| JGraphT | 1.5.2 | VERIFIED_RESOLVED | Exact version in reasoning-service POM; Java tests passed |
| React | 19.2.0 | VERIFIED_LOCKED | `frontend/package-lock.json`; `npm ci` succeeded |
| Vite / Vitest | 8.4.6 / 5.1.2 | VERIFIED_LOCKED | Exact direct versions in `frontend/package.json` and lockfile; build and tests passed |
| OpenAI Python SDK | 3.77.0 | VERIFIED_LOCKED | `services/ai-service/pyproject.toml` and `uv.lock`; live-provider request remains opt-in and unverified |
| Frontend npm audit | 0 vulnerabilities | VERIFIED_HOST | Reported by `npm ci` on 2027-01-02; does not replace full repository or container scans |
| OCI images / SBOM | Not resolved | IN_PROGRESS | Exact image digests, complete inventory, licenses, checksums and security scans remain outstanding |
