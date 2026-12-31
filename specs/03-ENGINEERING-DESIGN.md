# Sentinel-X — low-level design, implementation and release standards

Normative engineering specification. Implement all product requirements in [01-PRODUCT.md](01-PRODUCT.md) with the technology decisions and pinning gate in [02-TECH-STACK.md](02-TECH-STACK.md). This is a baseline low-level design; agent may refine leaf-level classes and endpoints with ADRs while preserving contracts and acceptance criteria. All examples are synthetic.

## 1. System decomposition and runtime topology

```mermaid
flowchart TD
  UI[React SPA] --> GW[NGINX API edge]
  GW --> W[Workspace / IR Java]
  GW --> R[Reasoning / assurance Java]
  GW --> A[Artifact Rust]
  GW --> I[AI Python]
  GW --> V[Validation Rust]
  W <--> Q[(RabbitMQ)]
  R <--> Q
  A <--> Q
  I <--> Q
  V <--> Q
  W --> WD[(Workspace DB)]
  R --> RD[(Reasoning DB)]
  A --> AD[(Artifact DB)]
  I --> ID[(AI DB)]
  V --> VD[(Validation DB)]
  W --> S[(Scoped artifact store)]
  A --> S
  V --> S
  V --> E[Isolated synthetic simulator]
```

Five independent services, one gateway, private broker, one local physical Postgres cluster with separately owned databases/roles, one object storage backend with scoped access. OIDC provider is separate. No service acts as master over others. A service may own domain-specific workflow state and request another service's output. All services can run independently with explicit unavailable dependency states; full workflows require corresponding services. Gateway does routing, TLS, coarse request limits only; downstream must authorize. Production user API exposed only through gateway; internal APIs and broker private. Large payloads by authenticated artifact references, not RabbitMQ messages. Avoid recursive synchronous call chains and distributed transactions.

## 2. Service responsibilities and dependency direction

All services follow domain -> application use cases -> ports -> adapters. Domain must not import Spring/SQL/HTTP, Axum/Tokio transport, or model provider clients where avoidable. Contract DTOs separate from domain entities; explicit mapping. Modules grouped by business capability; avoid one class/file per trivial function. Shared code restricted to contracts, build conventions and generic instrumentation, never shared domain database models.

| Service | Owns | Key use cases / ports | Independent failure behavior |
|---|---|---|---|
| Workspace | project, membership, artifact registry, immutable IR versions, review/approval and assessment projection, audit, report manifests | CreateProject, RegisterArtifact, PublishModel, ReviewFact, ApprovePlan, PublishRevision; ArtifactStore, Identity, ContractValidator, EventOutbox, scoped read clients | Can view last snapshot when others unavailable; queue requests; report incomplete assessment; no false current assurance. |
| Artifact | extraction and transform jobs, extraction fragments, parse diagnostics, source maps, revision proposals | ArtifactReader, FormatDetector, Extractor, ReferenceResolver, SourceLocator, SemanticDiffer, TransformAdapter, SandboxedCompiler | Failed/partial extraction yields diagnostics and coverage flags, no fabricated facts. |
| Reasoning | rule/knowledge registry, candidates, derivations, attack paths, findings, risk, obligations, dependencies, assurance revisions and plans | KnowledgeImporter, CandidateMapper, RuleEvaluator, GraphPort, RiskPolicy, ObligationFactory, ImpactPlanner, ResultClassifier, ReportProjection | Core works without AI; stale or unavailable inputs show incomplete/unknown. |
| AI | prompt/model configuration, inference runs, candidate and test/mitigation proposal records, feedback | ModelProvider, ContextRetriever, OutputValidator, BudgetGuard, PromptRegistry | Fixture/manual/deterministic mode clearly identified; retries bounded; no automatic confirmation. |
| Validation | approved-plan references, run/job state, environments, oracle observations, result manifests | PlanVerifier, SimulatorAdapter, ExecutionScheduler, TestInterpreter, OracleEvaluator, EvidenceWriter | Cancel/recover, incomplete run never pass; duplicate requests do not repeat consequential execution. |

Project-level permissions come from trusted identity + workspace membership, with versioned scoped internal authorization grants or authenticated membership check and short bounded cache; fail closed. Service-to-service requests use distinct service credentials, audience, project/snapshot scope and correlation IDs, not forwarding unrestricted user credentials. Every service enforces project isolation even if gateway routing is bypassed internally. Test approval lives in Workspace, includes reviewer identity and immutable plan/environment digest; Validation verifies against the authoritative approval before starting. Reasoning owns finding promotion and verifies review/observations; Workspace does not directly mutate findings. AI proposes to consumers; no service allows AI to approve or execute tests.

## 3. Canonical contract and model

Use JSON Schema draft 2020-12 for shared domain contracts; OpenAPI 3.1 for HTTP; schema files source-controlled under `contracts/`. Generate TypeScript DTOs and validate Java/Rust/Python mappings using golden cross-language fixtures. `additionalProperties:false` on normative v1 objects; forward compatibility via explicit version/extension namespace, new additive optional fields and versioned readers. Reject invalid, unsupported or unknown versions with precise errors. Never use an unstructured map as canonical facts. Domain validation checks referential integrity, project boundaries, IDs, predicates and provenance beyond JSON Schema.

IDs: UUIDs for database entities; stable semantic IDs (e.g. canonical AUTOSAR path + kind) scoped to project and persisted across model versions; deterministic identity mapping with collision detection and aliases for renames. Use UTC RFC3339 timestamps, SHA-256 lowercase hex, bounded arrays and strings, explicit enums; no floating-point security scores without documented units. Every derived record names input `project_id`, `snapshot_id`, schema/rule/knowledge version and assessment/run ID. Canonical snapshot contains immutable normalized system facts plus references to derived ledgers (materialize combined export, not mutable copies of findings). Canonical serialization: defined sorted keys/order for unordered collections, UTF-8, normalized number rules, documented cross-language hash test fixtures; use RFC8785-compatible approach if feasible. Distinguish raw artifact byte hash from semantic snapshot digest.

| Entity | Required fields / invariants |
|---|---|
| Project, Membership | id, tenant/owner, name, domain, scope, role, created_at, archived_at; no cross-project FK. |
| Artifact, ArtifactVersion | id, project_id, logical path, kind, content hash, byte size, media type, immutable object key, parent revision, source/import metadata, status. Never store external user paths as object keys. |
| IR snapshot | id, project_id, parent_snapshot_id, schema_version, manifest refs, canonical digest, adapter versions, coverage flags, approval refs, timestamp; published immutable. |
| Component / Asset | stable ID, type, label, zone, property set, interfaces and evidence refs; asset security goals. |
| Interface / Connection | endpoint refs, direction, protocol, service/route constraints, trust crossings, evidence; parallel edges distinct. |
| Trust zone / Control | scope/target, type, configuration reference, intended vs observed enforcement, evidence. |
| Requirement / Constraint | predicate or textual requirement, target, declared value, source, reviewer/approval status, version; not automatically an implementation fact. |
| Fact | id, predicate_id + typed arguments, truth_state, provenance refs, assertion kind (declared/inferred/static/observed), approval_state, scope, confidence rationale, conflicts, source dependencies. |
| Evidence | id, artifact version/hash, locator (file line/span, XML element path, JSON pointer, YAML location or run observation), extraction method/version, excerpt/digest, E1–E4 kind, review refs (E5), environment if dynamic, timestamp. |
| Candidate | id, target, threat taxonomies, required predicates, hypothesis, input refs, unknowns, proposal origin (deterministic/AI/fixture/manual), model/prompt if AI, review status. |
| Rule / Derivation | id, version, supported predicates, applicability pattern, conjunction/disjunction, negation constraints, inputs, ordered trace, outcome, unknowns, pruning reason. |
| AttackPath | id, goal, directed node/edge references, AND/OR steps, prerequisite evaluations, rule/evidence refs, bounded-search metadata, path status. |
| Finding | id, snapshot, candidate/path refs, classification, disposition, evidence refs, risk ref, freshness, mitigation refs, reviewer history; status transition append-only. |
| Risk | qualitative factor ratings + rationale, impact ratings, feasibility and risk result or unknown, matrix version, accepted-risk review/expiry if relevant. |
| Obligation | id, finding/path/requirement refs, protected asset/operation, intended property, preconditions, validation scope, status. |
| TestSpec | id/revision, obligation refs, input snapshot, allowlisted target, scenario steps, independent adversarial and benign oracles, cleanup/reset, environment profile, timeout/resource limits, plan digest, proposal provenance. |
| Approval | id, actor/role, subject kind + version/digest, snapshot/environment digest, outcome, reason, timestamp/expiry, revoke ref. |
| Run / Observation | run_id, plan/approval/snapshot/env digests, adapter version, timestamps, job state, step events, actual observed values, separate oracle outcomes, errors, log object digest, termination reason. |
| Mitigation / Revision | id, finding refs, change intent, predicted effect, patch/transform digest, original/new artifact hashes, build/schema validation, approval, revision and retest refs. |
| Dependency | source entity version -> dependent entity version, relation kind, evidence/rule origin, completeness flags. Include negative dependencies and scope indexes for newly added relations. |
| Review / Audit / Job | append-only actor/action/subject/correlation, old/new status, reason and timestamp; jobs have state, attempts, lease, heartbeat, error code, idempotency key. |

### State machine invariants

- Snapshot draft -> review_pending -> published (immutable); rejected draft remains historical. Edits create a new draft and new immutable ID upon publication. Optimistic concurrency via ETag/If-Match, no lost updates.
- Candidate proposed -> reviewed/accepted/rejected; accepted means eligible for deterministic analysis, not verified. Evidence references must exist and match input version; model-proposed refs are not trusted.
- Finding disposition transitions: under_investigation -> affected or not_affected after valid evidence/review; affected -> fixed after corrected revision + required passing oracles + authorized review. New conflicting evidence or new snapshot creates new assessment/transition to under_investigation, retains prior record. `stale` orthogonal. `not_affected` and `fixed` must be scoped to model and environment.
- Plan draft -> validated -> pending_review -> approved/rejected -> superseded/revoked; any plan/snapshot/required environment change invalidates approval. Approval must be bound to exact digest and authorized reviewer, no approval by AI or requester without required separation-of-duties policy.
- Job queued -> running -> succeeded/failed/cancelled/timed_out; retryable failures create new attempt with bounded retry policy. Crash recovery expires leases; uncertain execution -> interrupted/indeterminate then new isolated run only after safety check. `succeeded` means job completed, not tests passed. Test result overall PASS iff both oracle groups PASS and all required preconditions/cleanup and complete execution are valid; FAIL if a definitive oracle fail, otherwise INCONCLUSIVE/ERROR/SKIPPED as applicable. Never map error/unknown to PASS.

## 4. Storage design and transactions

One local Postgres cluster; distinct DB/roles for workspace, artifact, reasoning, AI, validation; no cross-DB joins/writes, no shared superuser in runtime. Migration owner separate. Use service-local UUID PK and `project_id` indexed; cross-service refs validated via contracts/snapshots, not cross-service FK. Use SQL types for indexed/queryable invariants and JSONB for versioned structured payloads. Append immutable historical versions; indexes on `(project_id, snapshot_id)`, job state/next_attempt, event IDs, dependency source/target, findings disposition/risk/freshness, evidence hashes. Use keyset pagination with stable ordering. Transactions are short; never hold DB lock across network/AI call. Outbox atomic with state writes, inbox dedupe atomic with local state update. Worker lease acquired with conditional update or SKIP LOCKED; timeouts/heartbeat; concurrency cap.

Tables (minimum):

| DB | Tables |
|---|---|
| workspace | projects, memberships, artifacts, artifact_versions, model_drafts, snapshots, fact_reviews, approvals, audit_events, assessment_views, report_exports, jobs, inbox, outbox |
| artifact | jobs, extraction_runs, extraction_fragments, diagnostics, source_maps, transform_runs, revision_outputs, inbox, outbox |
| reasoning | knowledge_packs, knowledge_entries, rule_sets, rule_versions, candidates, assessments, derivations, attack_paths, findings, finding_transitions, risks, obligations, dependencies, impact_plans, mitigation_evaluations, assurance_records, jobs, inbox, outbox |
| ai | provider_configs (secret ref only), prompt_versions, inference_jobs, proposals, usage_records, cache_entries (optional bounded), inbox, outbox |
| validation | approved_plan_refs, environments, test_runs, run_attempts, oracle_results, observations, evidence_manifests, leases, jobs, inbox, outbox |

Object storage: scoped immutable object keys e.g. `projects/<uuid>/artifacts/<sha256>` and `projects/<uuid>/runs/<uuid>/<digest>`, no user paths. Validate checksum on put/read and publish record only after durable put; reconcile orphan objects; scoped signed URLs short TTL, audit access; no public buckets. Per-project authorization and no cross-tenant dedup leakage. Upload quotas, streaming, max expanded size and bounded parser memory. Retention policy and verified backup/restore of Postgres and object store; preserve audit and original bytes according to retention/legal requirements. Do not put secrets, raw confidential content or unbounded logs in broker or observability data.

## 5. HTTP API (minimum routes and semantics)

Gateway prefix `/api/v1/`; route by service/domain. Use OpenAPI, validated request/response DTO, correlation ID, standard Problem Details JSON (code, status, safe detail, correlation_id, field errors), 401/403, 404, 409/412 version conflict, 422 invalid domain request, 429 capacity, 503 unavailable. Mutation requests idempotency key and request digest where repeatable; same key/different request -> 409. For long tasks return 202 with job URL. List pagination cursor and limit bounded; all queries project scoped; endpoints never return arbitrary host paths or secrets. SSE authenticated via safe same-origin session/fetch stream; reconnect using event cursor, fallback polling, no URL tokens. Actual endpoint names may be refined via ADR and contract tests.

| Owner | Methods / paths relative to `/api/v1` |
|---|---|
| Workspace | GET/POST `/projects`; GET/PATCH `/projects/{p}`; GET/PUT `/projects/{p}/members`; GET/POST `/projects/{p}/artifacts`; POST `/projects/{p}/artifact-uploads` (stream upload/finalize); GET `/projects/{p}/artifacts/{id}/versions`; GET/POST `/projects/{p}/snapshots`; GET `/projects/{p}/snapshots/{s}`; POST `/projects/{p}/model-drafts/{d}/reviews`; POST `/projects/{p}/model-drafts/{d}/publish`; GET/POST `/projects/{p}/approvals`; POST `/projects/{p}/approvals/{a}/revoke`; GET `/projects/{p}/audit`; GET/POST `/projects/{p}/reports`; GET `/projects/{p}/overview` |
| Artifact | POST `/projects/{p}/extractions`; GET `/projects/{p}/extractions/{id}`; POST `/projects/{p}/artifact-diffs`; POST `/projects/{p}/revisions`; GET `/projects/{p}/revisions/{id}`; GET `/projects/{p}/source-locations/{id}`; approved revision publication registered with Workspace |
| Reasoning | GET/POST `/projects/{p}/knowledge-packs`; GET/POST `/projects/{p}/rule-sets`; POST `/projects/{p}/assessments`; GET `/projects/{p}/assessments/{id}`; GET `/projects/{p}/findings`; GET `/projects/{p}/findings/{id}`; POST `/projects/{p}/findings/{id}/reviews`; GET `/projects/{p}/paths`; GET `/projects/{p}/paths/{id}/trace`; GET/POST `/projects/{p}/risks`; GET/POST `/projects/{p}/obligations`; POST `/projects/{p}/what-if`; POST `/projects/{p}/impact-plans`; GET `/projects/{p}/impact-plans/{id}`; GET `/projects/{p}/assurance` |
| AI | POST `/projects/{p}/ai/proposals` (kind fact/threat/test/mitigation/explanation); GET `/projects/{p}/ai/proposals/{id}`; POST `/projects/{p}/ai/copilot`; GET `/projects/{p}/ai/capabilities`; no mutation of approved domain records |
| Validation | GET/POST `/projects/{p}/test-plans`; GET `/projects/{p}/test-plans/{id}`; POST `/projects/{p}/test-plans/{id}/validate`; POST `/projects/{p}/test-runs` (approved digest only); GET `/projects/{p}/test-runs/{id}`; POST `/projects/{p}/test-runs/{id}/cancel`; GET `/projects/{p}/test-runs/{id}/observations`; GET `/projects/{p}/validation/capabilities` |
| Each | GET `/health/live`, `/health/ready` (internal); GET `/projects/{p}/{domain}/jobs/{id}`; GET `.../events` if streaming; POST `.../cancel` when applicable. |

Validation owns immutable plan revisions including manually authored and AI-drafted plans; approval record in Workspace verifies exact validated spec digest via Validation API; Reasoning owns obligation, linked by reference. Service-to-service internal endpoints expose immutable scoped snapshots, evidence, approval verification and job status; define explicit client timeout/retry only safe reads or idempotent operations.

## 6. Messaging and distributed reliability

AMQP durable topic exchange `sentinelx.events.v1`; explicit command queues `sentinelx.<service>.commands.v1` (one intended owner), service-owned durable event queues bound to needed routing keys. Use publisher confirms, mandatory routing or equivalent unroutable handling, manual acknowledgement after durable local commit, bounded prefetch, persistent messages; retry queues with exponential backoff+jitter and capped attempts (default 5, configurable); DLQ + audited authorized replay. Outbox relay claims rows, publishes with confirm, marks sent; crash may duplicate, inbox unique `(consumer,event_id)` prevents reapplication. For long jobs, consume into durable local job row then ACK; worker separately handles job. Do not hold broker delivery indefinitely. No claim of exactly-once delivery; guarantee idempotent effects. Use quorum queues in deployed replicated broker; single-node dev not HA.

Envelope (versioned contract):

```json
{
  "event_id": "uuid",
  "type": "SystemModelPublished",
  "schema_version": "1.0",
  "occurred_at": "2026-12-31T00:00:00Z",
  "producer": "workspace-service",
  "project_id": "uuid",
  "snapshot_id": "uuid-or-null",
  "aggregate_id": "uuid",
  "aggregate_version": 1,
  "correlation_id": "uuid",
  "causation_id": "uuid-or-null",
  "traceparent": "optional W3C trace context",
  "payload": { "snapshot_digest": "sha256", "artifact_manifest_ref": "opaque-id" }
}
```

Event contracts individually specify payload, producer, consumers, version. Minimal events: ArtifactRegistered (W->A); ExtractionCompleted/Failed (A->W); ModelReviewRequested/Resolved (W projections); SystemModelPublished (W->R/I); ThreatCandidatesProposed (I->R); AssessmentCompleted/Failed (R->W); ObligationCreated (R->I/V); TestProposalGenerated (I->V); TestPlanValidated (V->W); TestPlanApproved/Revoked (W->V); TestExecutionCompleted/Failed (V->R/W); AssuranceUpdated (R->W); MitigationProposed (I->R/A); RevisionPrepared (A->W); RevisionPublished (W->A/R); ChangeImpactComputed (R->W/V); RetestRequested (R->V only after required valid approval). Events refer to immutable IDs/digests, not raw source or credentials. Commands explicit targeted jobs rather than every event blindly starting work. Avoid feedback loops by correlation/causation and aggregate version. Out-of-order events buffered/reconciled against authoritative aggregate; never overwrite newer assessment with old event. A snapshot change marks projections stale even if downstream services unavailable. Reconcile missed events from authoritative API; log schema mismatch and dead letter, no silent loss.

## 7. Engineering algorithms and core implementation detail

### 7.1 Artifact extraction (Rust)

Use `ArtifactReader` streaming byte cap, type detector, manifest grouping; reject symlinks, traversal, archive expansion bombs, DTD/external entities, remote refs, unsafe YAML tags and excessive aliases/depth; no external file reads. AUTOSAR adapter loads related files into one model, validates supported version, resolves path references and maps selected ECU/connectivity elements into typed fragments. Preserve unknown XML and namespaces via supported round-trip, validate transformed artifact against same supported schema/semantic checks; compare untouched subtrees where meaningful. Store source locator and exact raw hash; do not assume absence of XML element means absence of control. C/C++: Tree-sitter for syntax extraction; Clang with provided/sanitized compile context for semantic facts; missing headers/flags -> diagnostic/unknown. Do not invoke arbitrary build scripts, plugins or compile flags; allowlist compiler invocation and include roots in isolated environment. JSON/YAML: strict schema and known paths, normalize connections/constraints, invalid/missing/ambiguous data retained as diagnostics. Requirements: preserve declaration vs implementation. LLM candidate extraction via AI service only from scoped approved excerpts, validate evidence references and manual review. Merge fragments by stable IDs, detect conflicts and unsupported constructs; publish only reviewed/valid model facts via Workspace. Coverage flags drive conservative impact decisions.

### 7.2 Knowledge and deterministic rules (Java)

Versioned packs with source URL/revision/license, taxonomy IDs and property mappings; import validated declarative JSON/YAML only, no executable rules. STRIDE per element/boundary; EMB3D property matching; CWE/CAPEC references not proof. Candidate canonical dedup key = snapshot + threat type + target + prerequisite signature, preserve origin variants. Rule representation: rule ID/version, typed predicate arguments, positive/negative conditions, AND/OR, output goal, evidence policy, explanation template; validate type/arity, no unrestricted eval, no nonterminating recursion. Implement bounded Datalog-style monotonic worklist/fixpoint for supported positive rules; negation only explicit three-state predicates or stratified policy; cycle detection and deterministic ordering. No rule infers a negative from absence of fact. Pure evaluator returns outcome, derivation, source IDs and unknowns. Contradictory evidence -> UNKNOWN and review. Resource budgets (max derivations, depth, graph paths, deadline) surface partial/incomplete analysis.

Truth evaluation:

| AND | S | U | N |
|---|---|---|---|
| S | S | U | N |
| U | U | U | N |
| N | N | N | N |

S=satisfied, U=unknown, N=unsatisfied. OR S dominates; N only when all N; otherwise U. NOT swaps S/N, U stays U. For protected diagnostic operation: topology route predicate and service existence required; declared authorization requirement distinct; `authorization_enforced` S -> corresponding absence condition N; N only if evidence establishes non-enforcement -> absence S; U -> absence U. Rules for all three cases; conditional path for U, supported modeled path for S absence, blocked path for N absence. Even all prerequisites satisfied does not automatically establish real exploitability. Derivation stores rule IDs, fact IDs, condition evaluation, evidence, scope and completeness. Independent review and appropriate evidence gate dispositions.

### 7.3 Graph and risk (Java/JGraphT)

Use directed multigraph with stable node/edge IDs, network topology graph separate from dependency graph and attack derivation graph. Preserve edge protocol, control and evidence. Reachability BFS/DFS with control predicate states; evaluate paths within explicit bounds, do not enumerate every path; consider cross-component combinations, cycle guards, alternative paths and AND/OR goals. Separate known reachable/blocked/conditional, report truncation, unresolved edges. Attack tree is a projection of graph, not a new truth source. For what-if, copy immutable snapshot into overlay and recompute affected rules; output predicted changes, never promote evidence. Risk method versioned qualitative impact/feasibility matrix, unknown allowed; compute only using stated rationale, support human review and risk filter without erasing findings. No numeric probabilities or CVSS for system-level attack chains.

### 7.4 AI service (Python)

`ModelProvider` protocol: generate(kind, validated_context, schema, budget) -> structured proposal + metadata. Adapters: FixtureProvider (offline clearly labeled), real hosted provider SDK, optional configured local endpoint. Explicit prompts per task with version; project-scoped evidence selection from verified IDs and sanitized excerpts, structured mapping first then FTS, no arbitrary tools/code access, treat retrieved content as data. Enforce schema, input IDs, enum, length, coverage, token/time budget, redaction and request consent for external transmission. Reject unknown evidence IDs and output injection; bounded repair attempt; preserve rejected output metadata safely. Store input hash, model/prompt/KB versions, latency/cost if provider reports, provider mode; cache only exact scoped input hashes, never reuse across project or stale version. No AI writes canonical model/findings/approval, no tools to run scripts. AI unavailable -> deterministic candidates/manual test plan path. Copilot answers cite actual object IDs, disclose missing information, draft actions only.

### 7.5 Structured test specification and independent oracles (Rust)

Schema and interpreter support typed, bounded synthetic operations (reset fixture, set approved synthetic session state, invoke allowlisted mock service operation, observe logical outcome, evaluate property, wait bounded, restore fixture). Targets are fixture logical IDs, never arbitrary interfaces/addresses/payloads. Plan contains setup, preconditions, scenario steps, oracle expectations and cleanup; prohibit arbitrary code, shell, file/network access and AI-generated scripts. Use independent expected outcomes from approved requirement/obligation, not simulator's implementation. Validate target availability, action/argument schema, resource limits, oracle coverage, environment binding, reviewer approval and plan digest. Two oracles run from equivalent clean state, independent observations; failures distinguish control breach from legitimate function broken. Overall PASS only both checks pass and execution complete. Example schema shape:

```json
{
  "schema_version": "1.0", "test_id": "TEST-UDS-001", "revision": 1,
  "project_id": "uuid", "snapshot_id": "uuid", "obligation_ids": ["OB-001"],
  "target_fixture": "synthetic-diagnostic-service",
  "environment_profile": "logical-v1",
  "preconditions": ["fixture_ready", "approved_operation_defined"],
  "scenarios": [
    {"kind":"adversarial","steps":[{"operation":"evaluate_fixture_operation","session":"unauthorized"}],"oracle":{"property":"operation_accepted","expected":false}},
    {"kind":"benign","steps":[{"operation":"evaluate_fixture_operation","session":"authorized"}],"oracle":{"property":"operation_accepted","expected":true}}
  ],
  "cleanup": "reset_fixture", "timeout_ms": 10000, "max_steps": 20
}
```

This illustrative DTO omits full approval fields; approval is a separate record. Do not encode actual vehicle message IDs/operations. Validate expected vs actual with typed observations; reject malformed or missing observation. Record individual oracle PASS/FAIL/INCONCLUSIVE, run exit status, environment and logs. Baseline plan templates and AI proposals support safe scenario combinations and varying synthetic properties rather than a fixed static checklist. Human approves exact bounded specification before execution.

### 7.6 Simulation runtime and native protocols

Two profiles: logical portable simulation (default, no privileged capabilities); Linux `vcan` integration profile (explicit isolated runner). Synthetic ECUs implement state machines/config independently of expected test oracles and analyzer knowledge. Separate source fixture revisions for accept-all, block-all, corrected and route changes; hidden benchmark labels not part of analyzer input. Logical simulation is not claimed as actual CAN timing or UDS conformance. Native profile uses Linux SocketCAN and ISO-TP support plus selected verified UDS client adapter and synthetic server; compare supported subset against reference expectations/independent fixtures; no real ECU endpoints, physical adapters or arbitrary bus targeting. Restrict to explicitly created virtual network namespace and `vcan` interfaces, check environment before bind; host provisioning by authorized operator only; no `--privileged`, host networking, socket mounts or global host CAN access. Separate coordinator container and sandboxed worker with read-only filesystem, ephemeral output dir, no broker/DB credentials, no external network, strict limits/timeouts, controlled IPC, cleanup. Use resource leases per simulator; cancellation kills/reaps subprocess and marks run incomplete. Run actual tests in eligible Linux CI; if vcan unavailable return unavailable, not fake successful native run. Do not claim timing, hardware safety or broader protocol validation.

### 7.7 Mitigation and redesigned artifacts

Proposal includes cause, evidence, mitigation options, affected controls and requirements, functional side effects and predicted effect. What-if overlay is immutable original + change delta, compute before/after paths and constraint violations, distinguish unknowns. Deterministic transformations for known JSON/YAML and supported ARXML elements; source C/C++ proposal via reviewed patch restricted to project files, syntax/compile checks using sandbox allowlisted fixture build. Reject path escapes, unrecognized patch targets, stale base hash, unsupported transformations. Save diff, original/new bytes and hashes, parsing/build validation results and reviewer. Publish separate version only after authorization; no original overwrite. Re-extract and generate actual new IR from revised artifacts; do not simply set control fact to desired value. Test both security and normal-use expectations, reviewer marks fixed only for tested scope. Export upgraded IR + revised artifact bundle and manifest with all validation statuses; label unvalidated patch proposal clearly.

### 7.8 Incremental assurance algorithm

1. Compare manifest raw SHA-256, additions/deletions, parser/schema/rule/knowledge/model/test/environment versions; unknown versions imply conservative invalidation.
2. Re-extract affected artifacts and semantic diff by stable IDs, properties, references, edges and facts. Treat rename as remove/add unless proven stable. Track source and rule dependencies and negative queries (absence/not reachable) via scope indexes. Added edges may create paths not in old graph; re-evaluate affected reachability cones or entire relevant domain if impact unclear.
3. Seed changed entities and affected query scopes; traverse reverse dependency graph with visited set. Include new/removed relations and dependent findings, obligations and tests; mark stale immediately, preserve history.
4. Recompute affected analysis from new snapshot; select required tests and newly generated obligations; invalidate approvals tied to old snapshot/environment. Require current approval; automatic scheduling may only execute when an explicitly current valid approval exists. If dependency coverage incomplete or uncertainty/budget exceeded, widen/full suite; no skipped-test security claim without evidence.
5. Record plan with selected/skipped reasons, full fallback flag, versions, coverage, approval requirements. Run/review affected tests; keep stale status until valid current evidence exists. Compare with independently labeled affected set and full run in benchmark; never claim universal no misses.

## 8. Frontend implementation contract

Feature-first React modules, typed API client generated from contracts; TanStack Query keys include project/snapshot/filter; invalidation on confirmed mutations and SSE events. React Router route guards UX only; server authorizes. UI layout: project/version header, sidebar, central view, inspector, copilot; lazy-load Monaco/React Flow, use bounded paginated lists, keyboard accessible tables and status text not color only. Provide real loading/error/retry/empty states and stale banners. Component graph nodes/edges derived from model response, not arbitrary renderer state; proposed edits sent to review workflow. Test review displays both oracles, environment scope, digest and approval status; run screen shows actual observations, no fake success. Mitigation diff uses original/proposal versions and approval action; report downloads authorized. Copilot cites clickable IDs; no sensitive prompt content in browser logs. No production hard-coded demo counts. Demo mode marked prominently. Responsive desktop-first, keyboard and contrast check. Implement functional browser acceptance tests for every major workflow, not just snapshot screenshots.

## 9. Coding methodology and quality standards

- SOLID pragmatically: one coherent responsibility per module; add abstractions only at actual variation (parser, model provider, graph/transport adapter, storage, rule evaluator); interfaces narrow and substitutable; domain depends on ports, adapters depend on domain. Prefer composition, immutable value objects, explicit results and pure functions for reasoning. DRY for repeated invariant logic, not premature shared service library. YAGNI: no generic workflow engine or redundant databases. KISS: simple data flow, explicit ownership and predictable failure modes.
- Java: records for immutable DTO/value types; enums/sealed types for finite states; constructor injection; no field injection, giant service classes or circular dependencies. Transaction boundary in application use case; parameterized SQL, explicit mapping, validation; avoid mutable shared state, bounded executors and clean shutdown. Unit test domain without Spring; integration test with real Postgres/RabbitMQ.
- Rust: typed errors via Result, no unwrap/panic in production request paths; ownership and lifetimes, minimal clones and allocations after profiling; bounded Tokio tasks, `spawn_blocking` with semaphore for native/CPU jobs; cancellation and timeout, `Send/Sync` intentionally. No unsafe except narrowly audited FFI; no arbitrary dynamic plugins. cargo fmt/clippy/test --locked.
- Python: typed async I/O, Pydantic strict validation and explicit domain models; no blanket except or blocking SDK in async loop; dependency injection through simple protocols; structured error codes; pytest, Ruff and mypy; bounded token/context and retries. AI is optional service capability, not source of truth.
- TypeScript: strict tsconfig, no `any` for domain contracts, runtime boundary validation where necessary, component composition, accessible UI, API query hooks; no business authority in browser; lint/typecheck/test/build.
- Security: no embedded secrets; dev `.env.example` only placeholders; no log raw tokens or confidential source; validate all paths and sizes; parameterized queries; dependency scanning, least privilege, secure headers, TLS in production, OIDC PKCE or secure server-managed session pattern, issuer/audience/expiry validation, CSRF protection for cookie auth, no localStorage bearer tokens. Roles viewer, engineer, tester, reviewer, admin with explicit permissions; separation of duties for critical approvals; audit every review and mutation. Do not use development auth bypass in production; separate dev realm and configuration, boot fails insecure production config.
- Git: small meaningful increments, preserve work, docs/ADRs for architectural decisions, no generated build output or credentials tracked; schema changes migration with compatibility tests, expand/contract for production, rollback plan or forward fix. Use versioned contract fixtures; no breaking changes without new version and migration path.

## 10. Production operations, reliability and performance

Build each service into nonroot multi-stage image, minimal runtime, health/readiness, graceful shutdown, resource caps, no privileged defaults; only gateway externally exposed in Compose. Isolate internal networks and AI egress. Config validation at startup. Health live process only; readiness checks required local dependencies with bounded timeouts; optional AI provider unavailable does not fail other services. Use connection pools, bounded worker queues, per-project quotas, concurrency limits, request timeout; backpressure 429/503 with Retry-After as appropriate. Exponential retry only idempotent operations, circuit breakers for repeated external faults. Cancellation and shutdown drain safe work or persist interrupted state. Recovery tests for broker unavailable, duplicate/out-of-order events, restart mid-job, stale approval, store timeout, partial parse, model error, timeout and tenant isolation.

OpenTelemetry traces with correlation IDs across HTTP/event/jobs; structured logs without sensitive payload; metrics for request p95, job duration/queue age/depth, error rates, retry/DLQ, extraction coverage, graph truncation, test outcomes and AI token/latency; low-cardinality labels (no per-project IDs in global metrics). Optional Prometheus/Grafana profile. Retain audit separately. Runbook for DB migration, backup/restore, dead-letter handling, key rotation, incident response, service outage, artifact retention and recovery. Compose local is not production HA; production topology uses replicated broker, HA Postgres, encrypted versioned object storage, TLS, secrets manager, appropriate scaling, and tested recovery procedures. Kubernetes manifests/Helm only if needed for chosen deployment; no cluster required for build.

Performance targets are provisional acceptance budgets on documented reference machine/dataset: p95 simple API under 300 ms excluding queue/inference, representative parse under 5s and deterministic analysis/change impact under 2s for small demo, no UI blocking by long jobs. Measure and report rather than fake thresholds; record dataset/hardware, median/p95/CPU/RAM and model cost. Bounded path search, incremental parsing/diffs, streaming uploads, indexed queries and selective retest before introducing new frameworks. Test scale with generated larger models; target safe degradation with explicit partial state, no unbounded combinatorial work. Define production SLOs and RPO/RTO after measurement/deployment; do not claim HA, 99.99% or SLA without evidence.

## 11. Test strategy and release gates

Test pyramid with cross-language golden contract tests. All MUST requirements traced in `docs/implementation/TRACEABILITY.md`. CI runs lock validation, lint, typecheck, unit, schema compatibility, DB migrations, integration, E2E, build, dependency/container scan and SBOM; native profile on eligible isolated Linux. Use actual DB/broker/object storage in integration, deterministic fake only for unit/offline AI fixture; no fake production APIs. Distinguish manual and automated, SKIPPED with reason. Test fixtures separate from hidden ground truth.

| Gate | Required checks |
|---|---|
| G1 Reproducible build | Exact locks and digests, supported versions, clean `make build`, migrations on empty and prior schema, no secrets. |
| G2 Contract | OpenAPI/schema validation, golden valid/invalid cross-language DTOs, backwards compatibility, unknown predicate and reference rejection. |
| G3 Evidence | E1–E5 semantics, unknown/contradictory conditions, candidate-only AI, missing auth complementary rules, review/status authorization, trace integrity. |
| G4 Ingestion | Real ARXML multi-file parse/refs/unsupported diagnostics, C/C++ syntax and Clang context, JSON/YAML errors, source locators, malicious input bounds; round-trip no unapproved changes. |
| G5 Reasoning | Three-valued truth tables, blocked/conditional/supported paths, multigraph/AND-OR/cycle/bounds, risk rationale, missing evidence and filtering retention. |
| G6 Validation | Approval exact digest, stale/revoked/unauthorized rejection, interpreter bounds, isolated logical and native profile, dual-oracle three variants, timeout/cancel/reset, duplicate run protection. |
| G7 Mitigation | What-if not evidence, valid revised artifact + upgraded IR, diff, reject stale/invalid patches, re-extract, compile fixture and retest, original preserved. |
| G8 Change impact | New edges/deletions/knowledge versions, stale, selective vs full fallback, hidden label benchmark, zero missed affected tests target with honest result. |
| G9 Distribution | Inbox/outbox replay, failure injection, retry/DLQ, stale projections, restarts, backup/restore and auth across services; no duplicate effects. |
| G10 UI | Browser tests project upload -> evidence -> findings -> approval -> test -> redesign -> retest -> reports; project isolation, accessibility, loading/error/stale states. |
| G11 Research | Synthetic 15–25 weaknesses/control cases, metrics/ablations/baselines with actual outputs; no invented comparisons; report scope/limits. |
| G12 Security | OWASP-style upload/auth/injection checks, prompt injection rejection, SSRF/egress restrictions, no physical interfaces, secrets scan, dependency and container scan; documented reviewed exceptions. |

At completion `make verify` must run required available gates and fail on genuine failure. If a required environment capability is absent, explicit blocked status and instructions to reproduce on correct target. Report actual commands, exit codes, tests passed/failed/skipped, logs, run IDs and benchmark artifacts; no invented results. Include working local demo, user guide, API docs, operations runbook, architecture ADRs, threat model of Sentinel-X, dependency inventory, source/requirement coverage and final release verification. Agent chooses sequence/plan but must not finish on scaffolding. See [AGENTS.md](../AGENTS.md).
