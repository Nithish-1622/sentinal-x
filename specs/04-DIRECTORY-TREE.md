```text
sentinel-x/
├── AGENTS.md
├── README.md
├── LICENSE
├── SECURITY.md
├── CONTRIBUTING.md
├── CHANGELOG.md
├── Makefile
├── Cargo.toml
├── Cargo.lock
├── rust-toolchain.toml
├── compose.yaml
├── compose.observability.yaml
├── compose.native.yaml
├── .env.example
├── .gitignore
├── .dockerignore
├── .editorconfig
├── .github/
│   └── workflows/
│       ├── ci.yml
│       ├── native-validation.yml
│       ├── security.yml
│       └── release.yml
├── specs/
│   ├── 01-PRODUCT.md
│   ├── 02-TECH-STACK.md
│   ├── 03-ENGINEERING-DESIGN.md
│   └── 04-DIRECTORY-TREE.md
├── reference-sources/
│   ├── WHAT IS SENTINEL.docx
│   ├── SentinelX Explained From Zero.docx
│   ├── SentinelX_Complete_Chat.md
│   └── SentinelX_Final_Project_Proposal.md
├── contracts/
│   ├── openapi/
│   │   ├── workspace.v1.yaml
│   │   ├── artifact.v1.yaml
│   │   ├── reasoning.v1.yaml
│   │   ├── ai.v1.yaml
│   │   └── validation.v1.yaml
│   ├── schemas/
│   │   └── v1/
│   │       ├── common.schema.json
│   │       ├── artifact.schema.json
│   │       ├── ir.schema.json
│   │       ├── fact.schema.json
│   │       ├── evidence.schema.json
│   │       ├── knowledge-pack.schema.json
│   │       ├── rule.schema.json
│   │       ├── candidate.schema.json
│   │       ├── attack-path.schema.json
│   │       ├── finding.schema.json
│   │       ├── risk.schema.json
│   │       ├── obligation.schema.json
│   │       ├── test-plan.schema.json
│   │       ├── approval.schema.json
│   │       ├── test-result.schema.json
│   │       ├── mitigation.schema.json
│   │       ├── dependency.schema.json
│   │       ├── impact-plan.schema.json
│   │       ├── job.schema.json
│   │       └── event-envelope.schema.json
│   ├── events/
│   │   └── v1/
│   │       ├── artifact-events.schema.json
│   │       ├── model-events.schema.json
│   │       ├── assessment-events.schema.json
│   │       ├── ai-events.schema.json
│   │       ├── test-events.schema.json
│   │       └── assurance-events.schema.json
│   ├── fixtures/
│   │   ├── valid/
│   │   ├── invalid/
│   │   └── canonical-hashes/
│   └── scripts/
│       ├── validate-contracts.sh
│       └── check-compatibility.sh
├── frontend/
│   ├── package.json
│   ├── package-lock.json
│   ├── .nvmrc
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── eslint.config.js
│   ├── components.json
│   ├── index.html
│   ├── Dockerfile
│   ├── public/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── app/
│   │   │   ├── router.tsx
│   │   │   ├── providers.tsx
│   │   │   └── AppShell.tsx
│   │   ├── api/
│   │   │   ├── generated/
│   │   │   ├── client.ts
│   │   │   ├── query-keys.ts
│   │   │   └── events.ts
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── layout/
│   │   │   ├── status/
│   │   │   └── evidence/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── projects/
│   │   │   ├── overview/
│   │   │   ├── artifacts/
│   │   │   ├── model-studio/
│   │   │   ├── architecture/
│   │   │   ├── knowledge/
│   │   │   ├── threats/
│   │   │   ├── attack-paths/
│   │   │   ├── risk/
│   │   │   ├── obligations/
│   │   │   ├── test-plans/
│   │   │   ├── test-lab/
│   │   │   ├── mitigations/
│   │   │   ├── assurance/
│   │   │   ├── copilot/
│   │   │   ├── reports/
│   │   │   ├── audit/
│   │   │   └── settings/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── styles/
│   │   └── test/
│   └── e2e/
│       ├── playwright.config.ts
│       ├── lifecycle.spec.ts
│       ├── permissions.spec.ts
│       └── failure-states.spec.ts
├── services/
│   ├── java/
│   │   ├── pom.xml
│   │   ├── mvnw
│   │   ├── mvnw.cmd
│   │   └── .mvn/wrapper/
│   ├── rust/
│   │   └── crates/
│   │       └── contracts/
│   │           ├── Cargo.toml
│   │           ├── src/
│   │           └── tests/
│   ├── workspace-service/
│   │   ├── pom.xml
│   │   ├── Dockerfile
│   │   └── src/
│   │       ├── main/
│   │       │   ├── java/com/sentinelx/workspace/
│   │       │   │   ├── WorkspaceApplication.java
│   │       │   │   ├── projects/{domain,application,adapters}/
│   │       │   │   ├── artifacts/{domain,application,adapters}/
│   │       │   │   ├── model/{domain,application,adapters}/
│   │       │   │   ├── reviews/{domain,application,adapters}/
│   │       │   │   ├── approvals/{domain,application,adapters}/
│   │       │   │   ├── reporting/{domain,application,adapters}/
│   │       │   │   ├── audit/
│   │       │   │   ├── security/
│   │       │   │   └── infrastructure/{config,http,persistence,messaging,storage}/
│   │       │   └── resources/
│   │       │       ├── application.yml
│   │       │       ├── db/migration/
│   │       │       └── templates/
│   │       └── test/
│   │           ├── java/com/sentinelx/workspace/
│   │           └── resources/
│   ├── reasoning-service/
│   │   ├── pom.xml
│   │   ├── Dockerfile
│   │   └── src/
│   │       ├── main/
│   │       │   ├── java/com/sentinelx/reasoning/
│   │       │   │   ├── ReasoningApplication.java
│   │       │   │   ├── knowledge/{domain,application,adapters}/
│   │       │   │   ├── candidates/{domain,application,adapters}/
│   │       │   │   ├── rules/{domain,application,adapters}/
│   │       │   │   ├── graph/{domain,application,adapters}/
│   │       │   │   ├── evidence/{domain,application,adapters}/
│   │       │   │   ├── findings/{domain,application,adapters}/
│   │       │   │   ├── risk/{domain,application,adapters}/
│   │       │   │   ├── obligations/{domain,application,adapters}/
│   │       │   │   ├── mitigation/{domain,application,adapters}/
│   │       │   │   ├── impact/{domain,application,adapters}/
│   │       │   │   ├── assurance/{domain,application,adapters}/
│   │       │   │   ├── security/
│   │       │   │   └── infrastructure/{config,http,persistence,messaging}/
│   │       │   └── resources/
│   │       │       ├── application.yml
│   │       │       └── db/migration/
│   │       └── test/
│   │           ├── java/com/sentinelx/reasoning/
│   │           └── resources/
│   ├── artifact-service/
│   │   ├── Cargo.toml
│   │   ├── Dockerfile
│   │   ├── migrations/
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── lib.rs
│   │   │   ├── domain/{artifacts,facts,evidence,revisions}/
│   │   │   ├── application/{extract,reconcile,diff,transform}/
│   │   │   ├── ports/
│   │   │   ├── adapters/
│   │   │   │   ├── parsers/{arxml,json,yaml,requirements,cpp}/
│   │   │   │   ├── clang/
│   │   │   │   ├── storage/
│   │   │   │   ├── persistence/
│   │   │   │   ├── messaging/
│   │   │   │   └── http/
│   │   │   ├── jobs/
│   │   │   ├── security/
│   │   │   └── config/
│   │   └── tests/{unit,contracts,integration,fixtures}/
│   ├── ai-service/
│   │   ├── pyproject.toml
│   │   ├── uv.lock
│   │   ├── .python-version
│   │   ├── Dockerfile
│   │   ├── migrations/
│   │   ├── prompts/v1/
│   │   │   ├── extraction.md
│   │   │   ├── threat-analysis.md
│   │   │   ├── test-generation.md
│   │   │   ├── mitigation.md
│   │   │   └── copilot.md
│   │   ├── src/sentinelx_ai/
│   │   │   ├── main.py
│   │   │   ├── domain/
│   │   │   ├── application/
│   │   │   ├── ports/
│   │   │   ├── providers/{fixture,hosted,local}/
│   │   │   ├── retrieval/
│   │   │   ├── validation/
│   │   │   ├── adapters/{http,persistence,messaging}/
│   │   │   ├── jobs/
│   │   │   ├── security/
│   │   │   └── config/
│   │   └── tests/{unit,contracts,integration,provider}/
│   └── validation-service/
│       ├── Cargo.toml
│       ├── Dockerfile
│       ├── migrations/
│       ├── src/
│       │   ├── main.rs
│       │   ├── lib.rs
│       │   ├── domain/{plans,oracles,runs,evidence}/
│       │   ├── application/{approve_check,schedule,execute,cancel}/
│       │   ├── interpreter/
│       │   ├── ports/
│       │   ├── adapters/{http,persistence,messaging,storage,simulator}/
│       │   ├── jobs/
│       │   ├── security/
│       │   └── config/
│       └── tests/{unit,contracts,integration,native}/
├── native/
│   └── clang-adapter/
│       ├── CMakeLists.txt
│       ├── src/
│       └── tests/
├── simulator/
│   ├── Cargo.toml
│   ├── Dockerfile
│   ├── src/
│   │   ├── main.rs
│   │   ├── ecu/
│   │   ├── gateway/
│   │   ├── logical_transport/
│   │   ├── vcan_transport/
│   │   ├── synthetic_diagnostics/
│   │   └── sandbox_ipc/
│   ├── profiles/
│   │   ├── logical-v1.json
│   │   └── vcan-v1.json
│   └── tests/
├── knowledge-base/
│   ├── manifest.json
│   ├── licenses/
│   ├── stride/
│   ├── emb3d/
│   ├── cwe/
│   ├── capec/
│   ├── packs/automotive/
│   ├── rules/automotive/
│   ├── policies/risk/
│   ├── templates/tests/
│   └── examples/custom-pack/
├── datasets/
│   └── synthetic-vehicle/
│       ├── manifest.json
│       ├── engineering-inputs/{arxml,architecture,config,requirements,source}/
│       ├── implementation-variants/{initial,block-all,corrected,route-regression,route-fixed}/
│       ├── scenarios/
│       └── expected-public-behavior/
├── benchmarks/
│   ├── README.md
│   ├── ground-truth/
│   ├── baselines/
│   ├── ablations/
│   ├── performance/
│   ├── regression-selection/
│   └── results/
├── tests/
│   ├── contracts/
│   ├── integration/
│   ├── lifecycle/
│   ├── resilience/
│   ├── security/
│   ├── isolation/
│   └── release/
├── infrastructure/
│   ├── nginx/
│   │   └── nginx.conf
│   ├── postgres/
│   │   └── init/
│   ├── rabbitmq/
│   │   ├── rabbitmq.conf
│   │   └── definitions.json
│   ├── object-storage/
│   ├── oidc/
│   ├── sandbox/
│   ├── observability/
│   │   ├── otel-collector.yaml
│   │   ├── prometheus.yml
│   │   └── grafana/
│   └── production/
│       ├── deployment.md
│       ├── backup-restore.md
│       └── security-hardening.md
├── scripts/
│   ├── doctor.sh
│   ├── bootstrap.sh
│   ├── build.sh
│   ├── migrate.sh
│   ├── seed.sh
│   ├── demo.sh
│   ├── test.sh
│   ├── test-e2e.sh
│   ├── verify.sh
│   ├── benchmark.sh
│   ├── dependency-inventory.sh
│   └── backup-restore-check.sh
└── docs/
    ├── architecture/
    │   ├── system-context.md
    │   ├── service-boundaries.md
    │   ├── data-ownership.md
    │   ├── event-catalog.md
    │   └── adr/
    ├── implementation/
    │   ├── STATUS.md
    │   ├── TRACEABILITY.md
    │   ├── DEPENDENCIES.md
    │   └── VERIFICATION.md
    ├── operations/
    │   ├── runbook.md
    │   ├── configuration.md
    │   └── incident-response.md
    ├── security/
    │   ├── threat-model.md
    │   └── privacy-and-data-handling.md
    ├── research/
    │   ├── evaluation-method.md
    │   ├── results.md
    │   └── limitations.md
    └── user-guide/
        ├── getting-started.md
        ├── assessment-workflow.md
        └── simulation-scope.md
```
