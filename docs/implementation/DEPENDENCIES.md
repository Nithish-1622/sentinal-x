# Resolved Dependency Inventory

This file is maintained as evidence, not as an upstream lock. Values marked
`HOST` are observed local tools; values marked `SEED` are candidates from the
approved technical specification and must remain untrusted until resolved.

| Component | Selected / observed | Status | Source / verification |
|---|---|---|---|
| Java | 25.0.1 host | IN_PROGRESS | `java -version`; target project release is 21 |
| Maven | 3.9.11 | VERIFIED_HOST | `mvn --version` |
| Node.js | 22.14.0 host | IN_PROGRESS | seed target 24 LTS |
| npm | 11.3.0 host | IN_PROGRESS | bundled npm for host |
| Python | 3.13.3 host | IN_PROGRESS | seed target 3.14.11 |
| uv | 0.14.0 host | IN_PROGRESS | seed target 0.13.9 |
| Docker | 29.1.3 | IN_PROGRESS | host inventory |
| Rust/Cargo | 1.101.0 (in `%USERPROFILE%\.cargo\bin`, not on `PATH`) | VERIFIED_HOST | `rustc --version` and `cargo --version` through the test script fallback location |
| Spring Boot | 4.2.1 | RESOLVE | Maven resolution required |
| JGraphT | 1.5.2 | RESOLVE | Maven resolution required |
| React | 19.2.0 seed | RESOLVE | npm resolution required |
| OpenAI Python SDK | 3.77.0 | VERIFIED_LOCKED | `services/ai-service/pyproject.toml` and `uv.lock`; live-provider request is opt-in and not executed without credentials |
