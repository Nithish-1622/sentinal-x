# Sentinel-X — approved technical framework and dependency baseline

Status: architecture selection; exact seed pins as of 31 December 2026. This document is **not a resolved lockfile**. Several release versions were verified against upstream documentation; remaining seed pins are candidates to resolve and security-check before use. Never assume availability, compatibility or current security support. The agent must produce a complete exact resolved dependency inventory and locks, not leave floating ranges or TODO versions in shipping code.

## 1. Architecture decisions

Domain-oriented, coarse-grained polyglot microservices; not a Java master backend and not a service per functionality. Each service has its own build, image, API, lifecycle, storage ownership and readiness. Use synchronous REST for queries/commands and durable AMQP events for long jobs and domain transitions. Domain-local durable coordination for workflows/approvals; no global omnipotent orchestrator. A gateway routes traffic and does not implement domain rules. No direct writes to another service's database. Local deployment uses Docker Compose; production can independently scale and deploy units without requiring Kubernetes during development.

| Deployable service | Stack | Scope and rationale |
|---|---|---|
| workspace-service | Java 21 LTS, Spring Boot MVC | Transactional project/access, immutable IR, artifact manifest, review, report aggregation; typed domain and mature security/data ecosystem. |
| reasoning-service | Java 21 LTS, Spring Boot MVC, JGraphT | Deterministic rule, evidence, candidate, path, risk, obligation, dependency and assurance logic; graph library in-process rather than graph service/database. |
| artifact-service | Rust 2024, Axum/Tokio, autosar-data, Tree-sitter, Clang adapter | AUTOSAR model operations, bounded parsing, code extraction, evidence locations, version diff and transformations. ARXML is XML; use Rust for domain tooling and native resource control, not because XML requires C++. |
| ai-service | Python, FastAPI, Pydantic, direct provider SDK | Structured model inference, context retrieval and generation; independent provider and job lifecycle. No authoritative security state. |
| validation-service | Rust 2024, Axum/Tokio, SocketCAN, native transport adapters | Isolated synthetic ECU simulation and test interpreter, protocol integration, job state and evidence logs; not a live automotive hacking tool. |
| frontend | React + TypeScript + Vite (unchanged) | Client-side desktop-like workspace; native static build behind NGINX. |

C/C++ is used for source analysis or safe synthetic fixture build via LLVM/Clang; no additional C++ web service. Do not use Go merely for orchestration. Reuse Linux SocketCAN/ISO-TP, and use an adapter for UDS client capability; protocol fidelity must be verified. If Rust automotive libraries do not meet requirements, preserve Rust service boundary and integrate a proven restricted adapter/reference implementation rather than invent protocols or pretend fidelity. ADR required.

## 2. Dependency pinning and compatibility gate (mandatory first implementation task)

- The agent must verify exact package names, releases, platform/MSRV, supported versions, licensing, API compatibility and security advisories using official registries/docs. Pin a supported, patched version within the selected architecture; if seed is unavailable, vulnerable or incompatible, choose a verified compatible replacement with ADR and update `docs/implementation/DEPENDENCIES.md`. No automatic adoption of prereleases or unbounded latest. Prefer security-patched releases over literal stale seeds. Where a BOM manages versions, use its exact selected release and export the effective dependency tree; do not override individual managed components without cause.
- Exact direct versions in package manifests; npm package-lock.json + npm ci; Maven wrapper, parent/BOM, dependency tree/plugin pins/checksum validation; Rust rust-toolchain.toml, Cargo.lock, `cargo ... --locked`; uv version plus `.python-version`, pyproject exact pins, uv.lock and `uv sync --locked`; OCI images pinned by immutable digest for release; GitHub Actions pinned to full commit SHA. Keep actual resolved dependency inventory, SBOM (CycloneDX or SPDX), licenses, source URLs, checksums, build date and scan results. Never fabricate a hash, lock or successful install.
- Seed table status `V` = release existence verified from upstream in this specification; `C` = proposed exact candidate, agent must verify/resolve; `BOM` = version determined by pinned BOM; `RESOLVE` = tool/image or generated component where exact current value was not confirmed, agent must obtain and record actual exact version before build. All used packages, including generated shadcn dependencies, test/dev tools and transitive libraries, must be pinned in manifests/locks or effective inventory. Do not install optional packages just to match the table.
- Run compile/import smoke across all languages, contract tests, npm audit, pip-audit or equivalent OSV, cargo audit, Maven/OCI scanning with an approved scanner; fail release on unresolved critical/high exploitable issues, record reviewed exceptions with expiry. Test actual version combination in clean containers. Never bypass SSL/checksum verification. Offline constraints may block version resolution; report it, do not invent results.

## 3. Runtime and tooling seed pins

| Item | Seed | Status | Notes |
|---|---|---|---|
| Java | Eclipse Temurin 21 LTS, exact current security patch RESOLVE | RESOLVE | Runtime and build JDK same family; check supported Spring Boot version. |
| Spring Boot parent/BOM | 4.2.1 | V | [Release](https://spring.io/blog/2026/12/17/spring-boot-4-2-1-available-now/); use supported patch and current starter names, Jackson version per BOM. |
| Maven wrapper | 3.9.11 | C | Pin distribution SHA; Maven compiler release 21. |
| Rust | 1.100.0 | C | Edition 2024; verify release and MSRV of selected crates, update to supported stable if needed. [Releases](https://blog.rust-lang.org/releases/) |
| LLVM/Clang | 21.1.8 | C | Match executable/library release, isolated build context; C17/C++17 fixture baseline. |
| Python | 3.14.11 | V | [Release](https://www.python.org/downloads/release/python-31411/); if provider dependencies fail, supported Python 3.13 security patch after ADR. |
| uv | 0.13.9 | V | Version visible in PyPI release provenance; verify installed distribution. |
| Node.js | 24 LTS, exact security patch RESOLVE | RESOLVE | [Release archive](https://nodejs.org/en/download/archive/v24). Only build/dev runtime. |
| npm | exact version bundled with selected Node release | RESOLVE | record exact version in packageManager, use npm ci. |
| Linux base | Ubuntu 24.04 LTS / compatible glibc base | RESOLVE | Exact image tag/digest and patched kernel for Linux vcan; no privileged application container. |
| Docker Engine/Compose plugin | supported stable exact releases RESOLVE | RESOLVE | Document tested versions; compose spec; default local profile. |

## 4. Frontend dependencies (same chosen technologies)

Seed versions are compatibility candidates, not promises of current security status. Verify React/React DOM match, Vite plugin/Node constraints, peer dependencies, Tailwind v4 setup and React Flow styles. Install only used packages. Prefer generated accessible shadcn/ui source checked in with exact CLI version recorded.

| Package | Exact seed | Status |
|---|---|---|
| react, react-dom | 19.2.0 each | C |
| typescript | 5.9.3 | C |
| vite | 7.2.2 | C |
| @vitejs/plugin-react | 5.1.0 | C |
| tailwindcss, @tailwindcss/vite | 4.1.17 each | C |
| shadcn CLI | 3.5.0 | C |
| react-router-dom | 7.9.5 | C |
| @tanstack/react-query | 5.90.5 | C |
| @xyflow/react | 12.9.2 | C |
| monaco-editor | 0.55.1 | C |
| @monaco-editor/react | 4.7.0 | C |
| recharts | 3.3.0 | C |
| lucide-react | 0.552.0 | C |
| clsx, tailwind-merge, class-variance-authority | 2.1.1 / 3.3.1 / 0.7.1 | C |
| @types/react, @types/react-dom, @types/node | 19.2.2 / 19.2.2 / 24.10.0 | C |
| eslint, @eslint/js, typescript-eslint | 9.39.1 / 9.39.1 / 8.46.4 | C |
| vitest, @testing-library/react, @testing-library/jest-dom, jsdom | 3.2.4 / 16.3.0 / 6.9.1 / 27.1.0 | C |
| @playwright/test | 1.56.1 | C |
| openapi-typescript (generated API types) | 7.10.1 | C |

Frontend state: React state/Context + TanStack Query; no Redux by default. REST fetch wrapper; React Router; SSE for job updates plus polling fallback. Monaco diff; React Flow for diagrams; Recharts for dashboards. Split bundles and lazy-load heavy editors/graph screens. Do not add Next.js, another graph library or UI framework. [Vite](https://vite.dev/), [React Flow](https://reactflow.dev/), [shadcn/ui](https://ui.shadcn.com/).

## 5. Java service dependencies

Use one Maven parent for Java build conventions but separately built services. Place the aggregator and wrapper at services/java; reference the sibling Java service modules using relative module paths and explicit parent relativePath, or move the aggregator to services/ if the build tool requires it. Spring Boot BOM 4.2.1 manages the exact versions of Spring Framework/MVC, Spring Security, Jackson, Data JDBC, AMQP, Actuator, validation, PostgreSQL JDBC driver, Flyway, JUnit/Mockito, Micrometer and testcontainers where covered; record effective versions, use supported artifact names and Flyway PostgreSQL module. No separate ORM, WebFlux or Spring Cloud unless measured need. Use JDBC repositories and SQL migrations, Java records/value types, virtual threads for bounded I/O only, dedicated bounded CPU pools. Use `RestClient` and broker client through ports.

| Dependency / role | Version | Status |
|---|---|---|
| Spring Boot web MVC, validation, actuator | 4.2.1 BOM | BOM |
| Spring Boot Data JDBC, AMQP, Security, OAuth2 Resource Server | 4.2.1 BOM | BOM |
| Flyway core + database-postgresql, postgresql JDBC | 4.2.1 BOM | BOM |
| Jackson JSON, Micrometer/Prometheus | 4.2.1 BOM | BOM |
| org.jgrapht:jgrapht-core | 1.5.2 | V ([history](https://github.com/jgrapht/jgrapht/blob/master/HISTORY.md)) |
| com.networknt:json-schema-validator | 2.0.0 | C; verify Jackson 3 / JSON Schema 2020-12 support |
| AWS SDK v2 S3 + BOM | 2.31.78 | C; verify patched compatible version |
| Spring Boot test starters, JUnit, Mockito, Testcontainers PostgreSQL/RabbitMQ | BOM where managed, otherwise RESOLVE exact | BOM/RESOLVE |
| Spotless Maven plugin | 2.44.4 | C |
| Maven Surefire/Failsafe, compiler plugin | BOM/plugin management, resolve effective | BOM |

Do not use Jackson serialization as security validation alone. Use schema + explicit domain checks. Versioned OpenAPI files are source-controlled; implementation conformance tests, no unnecessary documentation starter. Prefer standard Java security primitives and UUID/time types.

## 6. Rust service dependencies

Use a Cargo workspace for build conventions and shared **contract-only** crate. Cargo workspace members must be beneath the workspace root: set the workspace manifest, lockfile and rust-toolchain at repository root as shown in the tree. Do not create two competing workspace lockfiles. Exact crate pins in workspace manifests (`=x.y.z`) and committed Cargo.lock. Bounded async I/O and CPU blocking pools; no `unsafe` except reviewed FFI adapter. Separate simulator executable (no broker/database credentials) and service job coordinator. Use native OS APIs through audited libraries.

| Crate | Seed | Status / purpose |
|---|---|---|
| axum | 0.8.9 | V HTTP API |
| tokio | 1.55.1 | V bounded async runtime |
| serde | 1.0.230 | V typed serialization |
| serde_json | 1.0.157 | V JSON |
| tower-http | 0.6.6 | C body limits, tracing |
| tracing, tracing-subscriber | 0.1.41 / 0.3.20 | C structured logs |
| thiserror | 2.0.17 | C typed errors |
| uuid | 1.18.1 | C IDs |
| chrono | 0.4.42 | C timestamps |
| sha2, hex | 0.10.9 / 0.4.3 | C content digests |
| sqlx | 0.8.6 | C PostgreSQL, migrations and bounded pooling |
| lapin | 3.7.2 | C AMQP; confirm Tokio integration, choose supported client if needed |
| reqwest | 0.12.24 | C REST, TLS/timeouts |
| jsonschema | 0.33.0 | C contract validation |
| aws-sdk-s3 | 1.110.0 | C object storage; verify MSRV/SDK dependency constraints |
| autosar-data | 0.23.0 | V AUTOSAR 4 read/modify/write |
| tree-sitter, tree-sitter-c, tree-sitter-cpp | 0.25.10 / 0.24.1 / 0.23.4 | C grammar compatibility smoke mandatory |
| serde_yaml_ng | 0.10.0 | C safe YAML parsing; prefer maintained crate; reject unsupported tags/aliases/bounds |
| socketcan | 4.0.0 | V Linux vcan only; Rust 1.89+ documented |
| automotive | 0.6.0 | V candidate UDS/ISO-TP client; default features off, allow only virtual transport features |
| tempfile, proptest | 3.23.0 / 1.9.0 | C testing and bounded temp dirs |

AUTOSAR and protocol sources: [autosar-data](https://docs.rs/crate/autosar-data/0.23.0), [Axum](https://docs.rs/crate/axum/0.8.9), [Tokio](https://docs.rs/crate/tokio/1.55.1), [Serde](https://docs.rs/crate/serde/1.0.230), [serde_json](https://docs.rs/crate/serde_json/1.0.157), [SocketCAN crate](https://docs.rs/crate/socketcan/4.0.0), [automotive crate](https://docs.rs/crate/automotive/0.6.0), [Linux CAN](https://docs.kernel.org/networking/can.html), [Linux ISO-TP](https://docs.kernel.org/networking/iso15765-2.html), [Clang LibTooling](https://clang.llvm.org/docs/LibTooling.html). Library capabilities do not establish protocol conformance; test supported subset. The automotive crate client does not supply our independent ECU server behavior; implement bounded synthetic server fixture using approved virtual transport. No physical adapters, discovery, arbitrary CAN identifiers or actual vehicle operations exposed. For reference protocol tests use independently checked fixtures or a pinned reference client, not same encoder/decoder as sole oracle. 

## 7. Python AI service dependencies

Use Pydantic strict models, direct SDK and small provider adapter; no LangChain/CrewAI/LangGraph. Context is retrieved using scope-checked REST or supplied minimal immutable references, not cross-service database access. Async calls bounded by timeout/concurrency/quotas. No model ID hard-coded as universally optimal; environment-selected provider/model, recorded model/prompt/version. Default offline deterministic fixture provider labeled `fixture`, not a real AI result. Real provider disabled without configuration and explicit egress approval; never send proprietary artifacts by default.

| Package | Seed | Status |
|---|---|---|
| fastapi | 0.170.8 | V [PyPI](https://pypi.org/project/fastapi/) |
| uvicorn | 0.58.0 | V [PyPI](https://pypi.org/project/uvicorn/0.58.0/) |
| pydantic | 2.12.5 | V release existence; choose patched compatible v2 [PyPI](https://pypi.org/project/pydantic/) |
| pydantic-settings | 2.11.0 | C |
| openai | 3.77.0 | V [PyPI](https://pypi.org/project/openai/3.77.0/) |
| httpx | 0.28.1 | C |
| psycopg[binary,pool] | 3.2.13 | C Python 3.14 wheels verify |
| aio-pika | 9.5.8 | C |
| jsonschema | 4.25.1 | C |
| boto3 | 1.40.61 | C only if AI artifact storage needs it; prefer scoped references |
| pytest, pytest-asyncio | 8.4.2 / 1.2.0 | C |
| ruff, mypy, pip-audit | 0.14.4 / 1.18.2 / 2.9.0 | C |

Use SQL migrations for local AI job state and outbox, not unnecessary ORM. Add local inference adapter via compatible HTTP endpoint if available; do not require GPU or download model weights automatically. All model output remains a proposal. API usage/cost budgets, cache keys include model/prompt/inputs/knowledge versions; actual model evaluation only when configured.

## 8. Shared infrastructure and deployment

| Technology | Seed | Status / rationale |
|---|---|---|
| PostgreSQL | 18.7 | V [version policy](https://www.postgresql.org/support/versioning/); service-owned logical DBs, FTS, JSONB, transactions, backup/restore. |
| RabbitMQ | 4.4.2 | V [upstream](https://www.rabbitmq.com/docs/download); reliable jobs/events, confirms, manual ack, quorum queues in HA profile. |
| S3-compatible object storage | local single-node S3-compatible implementation and exact image RESOLVE; production managed S3-compatible endpoint | RESOLVE; choose maintained licensed implementation (e.g. MinIO only if support/license acceptable); no second object-store layer. Dev filesystem adapter for unit tests, object storage for integration. |
| NGINX | 1.28.0 | C; resolve supported patched tag/digest; serve frontend and route APIs, limits/TLS in production. |
| OIDC provider | existing enterprise IdP; local Keycloak 26.4.2 candidate | C; local test realm only, no default production passwords; pin supported release. |
| OpenTelemetry | OTLP spec, Java agent/SDK, Rust/Python SDK/collector compatible exact pins RESOLVE | RESOLVE; choose only required instrumentation, correlated trace IDs. |
| Prometheus, Grafana | 3.5.0 / 12.2.0 | C; optional observability profile; verify patched images. |
| GitHub Actions | actions/checkout, setup-java, setup-node, setup-uv, rust toolchain installer, container scan | RESOLVE full verified commit SHA; least permissions. |
| Kubernetes | optional production deployment design, no default install | Deferred; pin version if explicitly implemented for target cluster. |

Use one local Postgres instance with five isolated DB roles/databases, private broker and object store. Real production HA is deployment-specific: managed/redundant Postgres, replicated broker, versioned encrypted storage, replicas and backup restoration drills. Compose is not HA. No Redis, Kafka, Neo4j, pgvector, distributed workflow engine, service mesh or mandatory Kubernetes unless a measured bottleneck justifies an ADR. NGINX is a route/edge adapter, not a business controller. REST/OpenAPI 3.1, JSON Schema 2020-12, AMQP 0-9-1; gRPC only after profiling.

## 9. Benchmarks and technology validation

Validate representative multi-file ARXML parsing, reference resolution/round trip, C/C++ compilation context, deterministic Java rule/graph semantics, Rust protocol behavior and environment isolation, AI accuracy/cost and end-to-end failure recovery. Compare meaningful alternatives only when a bottleneck or unsupported feature is identified. Report hardware, dataset size, median/p95, peak memory, versions and limitations; no claim that Rust/Java are universally faster or the stack globally optimal. Keep correctness, maintainability and security ahead of microbenchmarks.
