# SentinelX

## Evidence-Driven AI Security Assurance Compiler for Automotive Embedded Systems

**Final project proposal and technical research report**\
**Version:** 1.0 --- 11 November 2026\
**Project category:** Applied cybersecurity research / software
engineering prototype\
**Primary domain:** Automotive embedded systems\
**Execution boundary:** Simulation-only; no testing against real
vehicles or live production ECUs

------------------------------------------------------------------------

## Executive Summary

Automotive embedded systems are not isolated programs. They are networks
of electronic control units (ECUs), gateways, communication buses,
diagnostic services, software components and security controls. A
weakness in one component may become consequential only when combined
with reachability, trust relationships, permissions, diagnostic access
and other system-specific conditions. Consequently, a list of
vulnerabilities or a generic threat-model report is not sufficient to
establish whether an attack scenario applies to a particular vehicle
architecture.

SentinelX addresses a specific engineering gap: **the absence of a
continuous, evidence-linked path from engineering artifacts to
system-specific attack reasoning, executable security obligations and
change-triggered re-assurance.**

SentinelX is proposed as a neuro-symbolic security assurance compiler.
It accepts automotive engineering artifacts such as AUTOSAR XML (ARXML),
structured architecture descriptions, selected C/C++ source and
configuration files, together with established threat knowledge from
CWE, CAPEC and MITRE EMB3D. It translates these inputs into a canonical,
versioned security intermediate representation: an evidence-linked graph
of ECUs, interfaces, communication paths, trust boundaries, controls,
constraints, findings and tests.

The central design principle is **AI may propose; evidence and
deterministic reasoning must justify; tests must validate; changes must
trigger re-assurance.** An LLM can extract candidate facts from
documents, propose threat hypotheses, explain derivations and draft test
specifications. It cannot independently declare an attack feasible,
confirm a vulnerability or approve a security constraint. Candidate
facts are schema-validated and, where ambiguous or consequential,
reviewed by an engineer. A Datalog-style rule engine derives attack
paths from approved facts and explicit prerequisites. Three-valued
condition evaluation---SATISFIED, UNSATISFIED and UNKNOWN---prevents
missing information from being silently converted into a vulnerability
or an assumed attack capability.

Each finding carries two separate classifications: an evidence level and
a finding disposition. Evidence progresses from declared, through
inferred and statically evidenced, to dynamically confirmed and human
validated. Finding dispositions distinguish under-investigation,
affected, not-affected and fixed states, with a separate internal
mitigation tracking state where needed. Each actionable finding can
produce a security obligation and an executable test specification
containing preconditions, adversarial and benign oracles, expected
results and traceability.

The prototype is intentionally bounded to an AUTOSAR-style automotive
network of approximately six to eight ECUs, including a telematics unit,
central gateway, infotainment ECU, body controller, powertrain ECU,
diagnostic interface, instrument cluster and security gateway.
Validation takes place in a virtual CAN/UDS environment. A
dependency-based change-impact engine identifies which security facts,
attack paths, obligations and tests are affected by a changed artifact,
then reruns the selected tests.

The research contribution is not the invention of STRIDE, Datalog,
attack trees, VEX, AI-based threat modelling or regression test
selection individually. It is the proposed integration of evidence
governance, deterministic prerequisite-aware attack reasoning,
dual-oracle executable security obligations and incremental re-assurance
into one traceable automotive security workflow. The project will be
evaluated on a synthetic but realistic benchmark containing 15--25
seeded weaknesses, with independent ground-truth review and comparisons
against LLM-only STRIDE, STRIDE rules without evidence gating, EMB3D
mapping alone and an existing threat-modelling tool where feasible.

------------------------------------------------------------------------

# 1. Project Identity and Core Ideology

## 1.1 Project name

**SentinelX --- Evidence-Driven AI Security Assurance Compiler for
Automotive Embedded Systems**

Use this name consistently. The project is not a generic "cyber-physical
security engine", a universal vulnerability scanner or a complete
vehicle cybersecurity platform.

## 1.2 One-sentence definition

SentinelX compiles automotive engineering artifacts into an
evidence-linked security model, derives system-specific attack paths
through deterministic rules, converts applicable threats into executable
security obligations, and selectively revalidates those obligations when
relevant system artifacts change.

## 1.3 Core ideology: evidence must travel with every security claim

The central idea is not "use AI to find more threats." It is:

> **A security claim should never be separated from the evidence,
> assumptions, prerequisites, tests and change history that justify
> it.**

Many security workflows produce a threat list, risk score or attack
tree. Those outputs can be useful, but a reviewer may still need to ask:

-   Which source artifact supports this claim?
-   Is the component actually present in this architecture?
-   Is the relevant interface reachable?
-   Is the required authentication state known?
-   Is this a declared fact, a model inference or an experimentally
    observed weakness?
-   What test would demonstrate the weakness?
-   Does the mitigation block the attack without breaking legitimate
    behaviour?
-   If the gateway configuration changes next week, which previous
    conclusions must be revisited?

SentinelX makes these questions part of the data model and compiler
pipeline rather than leaving them to informal review.

## 1.4 The assurance chain

The project's main unit of value is a traceable chain:

**Engineering artifact → extracted fact → evidence record → security
constraint → threat candidate → rule derivation → attack path → risk
assessment → security obligation → executable test → result →
change-triggered re-assurance.**

A finding is not treated as a self-contained paragraph. It is a linked
object in this chain.

## 1.5 Why call it a compiler?

A compiler does more than read a file and produce a report. It
translates source artifacts into a structured intermediate
representation, runs defined transformation and analysis passes, and
emits outputs that can be checked or executed.

SentinelX follows that pattern:

  -----------------------------------------------------------------------
  Compiler concept                    SentinelX equivalent
  ----------------------------------- -----------------------------------
  Source files                        ARXML, architecture JSON, source
                                      code, configuration, threat
                                      knowledge

  Parsing and semantic extraction     ECU, interface, signal,
                                      trust-boundary, control and
                                      constraint extraction

  Intermediate representation (IR)    Canonical evidence-linked security
                                      graph

  Analysis passes                     Attack-surface extraction, threat
                                      applicability, rule reasoning, risk
                                      assessment

  Code generation                     Security obligations and executable
                                      test specifications

  Execution / validation              Virtual CAN and UDS test execution

  Incremental compilation             Re-analysis of dependencies
                                      affected by changed artifacts

  Build outputs                       Evidence ledger, attack paths,
                                      tests, results and traceability
                                      exports
  -----------------------------------------------------------------------

The term "compiler" therefore has a specific architectural meaning in
this proposal.

------------------------------------------------------------------------

# 2. Problem Statement

## 2.1 Context

Modern vehicles contain distributed embedded systems that communicate
over in-vehicle networks and interact with external environments. A
vehicle's security posture depends not only on the presence of
individual weaknesses but also on how components connect, what messages
they accept, which trust boundaries they cross, what access controls
apply and how the system is configured.

Automotive cybersecurity engineering uses threat analysis and risk
assessment, architecture modelling, vulnerability analysis, security
requirements, testing and lifecycle management. However, the information
needed for these activities is often distributed across different
artifacts and tools.

## 2.2 Specific problem

The project targets four connected gaps:

1.  **Evidence fragmentation:** architecture, code, configuration,
    threat knowledge and test evidence are maintained in different
    forms. It is difficult to preserve a clear source trail for every
    security conclusion.
2.  **Applicability uncertainty:** generic threat mappings and
    AI-generated attack scenarios may not establish whether all
    prerequisites hold in a particular system.
3.  **Threat-to-test discontinuity:** a threat or mitigation
    recommendation may not be converted into an executable test that
    checks both attack resistance and legitimate operation.
4.  **Stale assurance:** a change to a gateway, ECU interface or
    diagnostic configuration can invalidate previous reasoning, but the
    affected findings and tests may not be identified and revalidated
    systematically.

## 2.3 Problem statement

Automotive embedded-system security assessments need to connect system
architecture and implementation evidence to system-specific threat
reasoning, executable validation and lifecycle change management.
Existing approaches provide important parts of this workflow, but the
project addresses the engineering problem of maintaining a traceable
relationship between what the system is, what threats may apply, why an
attack path is considered possible, how a control is validated, and
which conclusions must be revisited after a change.

## 2.4 What SentinelX does not claim

SentinelX is not proposed as:

-   A universal vulnerability scanner for all embedded domains.
-   A replacement for automotive cybersecurity engineers or formal TARA
    review.
-   A tool that can infer complete runtime behaviour from ARXML alone.
-   A system that proves a vehicle is secure.
-   A production penetration-testing platform.
-   A certification engine for ISO/SAE 21434 or UNECE R155.
-   A digital twin or hardware-in-the-loop platform.
-   An autonomous LLM that decides whether a vulnerability is
    exploitable.

These boundaries are essential to keeping the proposal technically
credible and buildable.

------------------------------------------------------------------------

# 3. Proposed Scope and Prototype System

## 3.1 Primary domain: automotive embedded systems

The first implementation will target an AUTOSAR-style ECU network.
Industrial PLCs, robotics, medical devices, aerospace and other embedded
domains are outside the MVP. The architecture may later support
additional adapters, but they are future work, not part of the initial
claim.

## 3.2 Representative network

The prototype will model approximately six to eight logical ECUs:

  -----------------------------------------------------------------------
  ECU / component         Representative          Security-relevant
                          responsibility          aspects
  ----------------------- ----------------------- -----------------------
  Telematics Control Unit External connectivity   External entry points,
  (TCU)                                           update path, remote
                                                  communication

  Central Gateway         Routes communication    Trust boundaries,
                          between networks        filtering, diagnostic
                                                  routing

  Infotainment ECU        User-facing and         External interfaces,
                          connected services      software services,
                                                  network access

  Body Control Module     Body electronics        Control messages,
  (BCM)                                           accepted senders,
                                                  command authorization

  Powertrain ECU          Powertrain-related      Critical commands,
                          control                 trusted message sources

  Diagnostic interface /  Diagnostic services     UDS sessions,
  ECU                                             SecurityAccess, service
                                                  permissions

  Instrument Cluster      Driver information      Message integrity,
                                                  source validation

  Security Gateway        Security enforcement    Authentication, routing
                                                  policy, access
                                                  restrictions
  -----------------------------------------------------------------------

The exact ECU allocation may be adjusted to fit the selected ARXML
representation. The model is illustrative and must not be presented as a
universal vehicle topology.

## 3.3 Protocol and artifact scope

The MVP focuses on:

-   CAN communication relationships.
-   UDS diagnostic access and selected services.
-   ECU-to-ECU communication paths.
-   Trust zones and trust-boundary crossings.
-   Authentication and authorization controls.
-   Message origin and permitted-sender constraints.
-   Selected source-code interfaces and entry points.
-   Architecture and configuration changes.

The MVP does not attempt comprehensive Ethernet, SOME/IP, wireless,
firmware, boot-chain or hardware security analysis. These may be
considered later if the core pipeline is complete.

## 3.4 Input formats

**Primary input** - ARXML describing relevant ECU, communication and
configuration information.

**Secondary structured input** - JSON architecture model. - Structured
draw.io export or a manually prepared JSON representation of a
diagram. - YAML security constraints and reviewer-approved assumptions.

**Selected implementation evidence** - C/C++ source code. -
Configuration files. - Diagnostic service definitions where available.

**Threat knowledge** - CWE. - CAPEC. - MITRE EMB3D. - Relevant
documented attack scenarios and security guidance.

ARXML is the primary structured architecture source. Diagram OCR is
deliberately excluded from the MVP because extracting a trustworthy
system model from arbitrary pictures would add uncertainty and
implementation cost.

------------------------------------------------------------------------

# 4. Overall Architecture

## 4.1 High-level pipeline

``` text
Engineering Artifacts
  |
  +-- ARXML
  +-- Architecture JSON
  +-- C/C++ source
  +-- Configuration
  +-- CWE / CAPEC / EMB3D
  |
  v
Parsing and Extraction
  |
  +-- Deterministic parsers
  +-- Static code extraction
  +-- LLM-assisted candidate extraction
  +-- Schema validation
  +-- Human approval for ambiguous facts
  |
  v
Canonical Security Intermediate Representation
  |
  +-- Versioned YAML / JSON
  +-- Evidence-linked graph
  +-- Components and interfaces
  +-- Trust boundaries
  +-- Constraints and controls
  +-- Findings and dependencies
  |
  v
Security Analysis Passes
  |
  +-- Attack-surface extraction
  +-- STRIDE per element / boundary
  +-- EMB3D property-to-threat candidates
  +-- Threat applicability assessment
  +-- Datalog-style rule derivation
  +-- AND / OR attack paths
  +-- ISO/SAE 21434-style TARA support
  |
  v
Security Obligation Generation
  |
  +-- Preconditions
  +-- Adversarial oracle
  +-- Benign oracle
  +-- Expected result
  +-- Traceability
  |
  v
Simulation and Test Execution
  |
  +-- Virtual CAN
  +-- Simulated UDS ECU
  +-- pytest orchestration
  +-- Test result and evidence
  |
  v
Assurance Outputs
  |
  +-- Evidence ledger
  +-- Finding lifecycle
  +-- Attack trees
  +-- Test reports
  +-- JSON / Markdown / SARIF
  +-- CI integration
  |
  v
Change Detection and Incremental Re-assurance
```

## 4.2 Architectural modules

  -------------------------------------------------------------------------
  Module                  Responsibility          Main output
  ----------------------- ----------------------- -------------------------
  Artifact Ingestion      Load and identify       Parsed artifact inventory
                          source artifacts        

  Extraction              Extract candidate       Typed facts with source
                          architecture and        locations
                          security facts          

  Evidence Manager        Track provenance,       Evidence records
                          level, review and       
                          confidence state        

  Canonical Model Manager Maintain the versioned  YAML/JSON model and graph
                          security IR             

  Threat Knowledge        Import structured CWE,  Threat/property/control
  Adapter                 CAPEC and EMB3D         records
                          information             

  Threat Analysis         Apply STRIDE and        Candidate threats
                          property-to-threat      
                          mappings                

  Rule Reasoner           Evaluate prerequisites  Rule traces and attack
                          and derive attack paths graph

  Risk Assessment         Support TARA-style      Risk assessment record
                          feasibility and impact  
                          analysis                

  Obligation Generator    Convert applicable      Security obligations
                          findings into testable  
                          requirements            

  Test Generator          Create schema-validated Test specifications
                          test specifications     

  Test Executor           Execute tests in        Results and logs
                          simulation              

  Change Impact Engine    Identify affected model Selective re-assurance
                          dependencies and tests  plan

  Reporting and CI        Export evidence and run Reports and CI status
                          selected checks in CI   
  -------------------------------------------------------------------------

------------------------------------------------------------------------

# 5. Canonical Security Intermediate Representation

## 5.1 Why an intermediate representation is necessary

If every analysis module reads ARXML, source code and threat libraries
independently, the project will create duplicated parsing, inconsistent
assumptions and weak traceability. The canonical security IR provides
one common representation that every analysis pass can consume.

It is the central data contract of SentinelX.

## 5.2 Core entities

The initial model should contain:

-   **Artifact:** a source file, version, content hash and format.
-   **Component:** ECU, software component, service or logical
    subsystem.
-   **Interface:** a communication or callable interface.
-   **Connection:** a directed or bidirectional relationship between
    components.
-   **Trust zone:** a security boundary or domain.
-   **Control:** authentication, filtering, authorization, integrity or
    other security mechanism.
-   **Constraint:** an approved statement about intended system
    behaviour.
-   **Fact:** a typed assertion about the architecture or
    implementation.
-   **Evidence:** provenance supporting a fact or finding.
-   **Threat candidate:** a possible threat mapped to an element or
    boundary.
-   **Rule:** a deterministic condition used to derive security
    conclusions.
-   **Attack path:** a sequence or graph of prerequisite-dependent
    attack steps.
-   **Finding:** an observed weakness, potential threat or assumption.
-   **Obligation:** a testable security requirement derived from a
    finding.
-   **Test specification:** preconditions, stimulus, oracles and
    expected results.
-   **Test result:** execution status, logs, timestamp and environment.
-   **Dependency:** a relationship used for change-impact analysis.
-   **Review event:** approval, rejection, status change or reviewer
    comment.

## 5.3 Provenance model

Every extracted or derived fact must retain:

-   Artifact identifier.
-   Artifact version or hash.
-   Source location: XML path, JSON pointer, file path and line range
    where available.
-   Extraction method.
-   Evidence level.
-   Creation time.
-   Reviewer status.
-   Parent facts or rules for derived information.

A derived attack path must point back to the facts and rules that
produced it. A test result must point to the obligation and test
specification that it validates.

## 5.4 Illustrative model fragment

``` yaml
model_version: "1.0"
system:
  id: "vehicle-prototype-01"
  domain: "automotive"
  architecture_profile: "AUTOSAR-style"

components:
  - id: "TCU"
    type: "ecu"
    trust_zone: "external_connected"

  - id: "GW"
    type: "gateway"
    trust_zone: "vehicle_network"

connections:
  - id: "TCU_TO_GW"
    source: "TCU"
    target: "GW"
    protocol: "CAN"
    evidence_refs:
      - "EV-ARXML-001"

constraints:
  - id: "C-DIAG-001"
    statement: "Protected diagnostic services require an authenticated session"
    status: "human_approved"
    evidence_refs:
      - "EV-REQ-004"

facts:
  - id: "F-001"
    predicate: "communicates_with"
    arguments: ["TCU", "GW"]
    truth_state: "satisfied"
    evidence_level: "statically_evidenced"
    evidence_refs:
      - "EV-ARXML-001"
```

This is a conceptual schema example. The actual implementation should
define JSON Schema or Pydantic models, identifiers, enumerations,
validation rules and migration behaviour.

## 5.5 Versioning and state management

The canonical model must be:

-   Version-controlled.
-   Diffable.
-   Schema-validated.
-   Reproducible from a recorded set of input artifacts and tool
    versions.
-   Editable through a controlled review workflow.
-   Linked to assessment runs and test results.

The model should not silently overwrite previous findings. Changes
should create a new assessment state while preserving history.

------------------------------------------------------------------------

# 6. Evidence Governance: The Central Trust Mechanism

## 6.1 Evidence levels

Every important fact and finding must carry an evidence level.

  -----------------------------------------------------------------------
  Level             Name              Meaning           Example
  ----------------- ----------------- ----------------- -----------------
  E1                Declared          Stated in a       A requirement
                                      requirement,      states that
                                      design document   diagnostic access
                                      or configuration  requires
                                      declaration       authentication

  E2                Inferred          Derived by a      A possible path
                                      model but not     inferred from a
                                      independently     topology
                                      confirmed         

  E3                Statically        Found in source   A routing entry
                    evidenced         code, ARXML or    is present in
                                      configuration     ARXML

  E4                Dynamically       Reproduced in the An unauthorized
                    confirmed         defined           UDS request is
                                      simulation        rejected by the
                                      environment       simulated ECU

  E5                Human validated   Reviewed and      A reviewer
                                      signed off by an  accepts the
                                      engineer          finding and its
                                                        evidence
  -----------------------------------------------------------------------

These levels describe evidence provenance and validation, not a
mathematical confidence score. They are not necessarily a simple
monotonic ladder: human review may validate a conclusion while the
underlying evidence remains static or simulated. Preserve both the
underlying evidence type and the review event.

## 6.2 Finding classification

Each finding must also be classified as one of:

-   **Observed weakness:** an issue directly supported by static or
    dynamic evidence.
-   **Potential threat:** a threat scenario whose applicability or
    exploitability remains conditional.
-   **Assumption:** an unverified premise used for analysis.

This prevents a potential attack scenario from being presented as a
discovered vulnerability.

## 6.3 Three-valued condition logic

For each attack prerequisite or approved security constraint, use:

  -----------------------------------------------------------------------
  State                               Meaning
  ----------------------------------- -----------------------------------
  SATISFIED                           Available evidence supports the
                                      condition

  UNSATISFIED                         Available evidence establishes that
                                      the condition does not hold

  UNKNOWN                             Evidence is insufficient or
                                      conflicting
  -----------------------------------------------------------------------

Unknown must remain unknown. It must not automatically be converted to
satisfied, unsatisfied or vulnerable.

## 6.4 Finding disposition

Use a VEX-inspired lifecycle:

-   `under_investigation`
-   `affected`
-   `not_affected`
-   `fixed`

Maintain `mitigated` as a separate internal control-treatment state if
needed. Do not conflate internal tracking states with formal VEX status
values.

A disposition change requires a justification and supporting evidence.
For example, `not_affected` should identify why the relevant code,
interface or attack prerequisite is absent or unreachable.

## 6.5 Evidence ledger

The evidence ledger records:

-   Assessment plan and scope.
-   Input artifacts and versions.
-   Facts extracted.
-   Assumptions and unknowns.
-   Threat candidates.
-   Rule derivations.
-   Findings and dispositions.
-   Security obligations.
-   Test runs and outcomes.
-   Reviewer approvals.
-   Open investigation items.

The ledger should be structurally inspired by machine-readable
assessment approaches such as OSCAL, but the MVP should not attempt to
implement the full OSCAL standard.

------------------------------------------------------------------------

# 7. AI-Assisted Extraction and Neuro-Symbolic Reasoning

## 7.1 AI's role

The LLM is an untrusted proposer. It can assist with tasks that benefit
from language understanding:

-   Extract candidate facts from unstructured engineering documents.
-   Identify possible security-relevant statements.
-   Suggest candidate threat scenarios not directly represented by a
    static mapping.
-   Propose candidate rules for engineer review.
-   Explain a deterministic derivation in natural language.
-   Draft a test specification from an approved obligation.
-   Generate focused clarification questions for unknown conditions.

The LLM cannot:

-   Mark a threat feasible.
-   Confirm a vulnerability.
-   Decide that an unknown prerequisite is satisfied.
-   Approve a constraint.
-   Override deterministic test results.
-   Change a finding disposition without a permitted review workflow.

## 7.2 Guardrails

1.  Use a fixed extraction schema.
2.  Validate output with Pydantic or JSON Schema.
3.  Require source references for extracted facts.
4.  Reject facts without sufficient provenance.
5.  Use a human approval step for ambiguous or consequential facts.
6.  Permit explicit `unknown` and `needs_human_review` responses.
7.  Use repeated extraction on selected ambiguous inputs to detect
    disagreement.
8.  Treat agreement between repeated model calls as a consistency signal
    only, not proof of truth.
9.  Cache requests and record model/version/prompt configuration for
    reproducibility.
10. Keep deterministic analysis operational even when the LLM is
    unavailable.

## 7.3 Neuro-symbolic design

The system combines:

-   **Neural component:** language understanding and candidate
    generation.
-   **Symbolic component:** typed facts, constraints, rules and logical
    derivations.
-   **Evidence component:** source provenance, validation level and
    review state.
-   **Execution component:** tests that evaluate expected system
    behaviour.

This architecture is more controlled than allowing an LLM to generate a
complete attack tree and treating the generated tree as an assessment
result.

## 7.4 Avoiding static-library limitations

A purely fixed threat library may miss a new or unusual scenario.
SentinelX therefore permits AI-proposed hypotheses and rule candidates.
However, new candidates enter the reasoning model only after schema
validation and, where required, human approval. The approved rule set is
versioned and evaluated against known cases.

This creates a controlled route for extending the threat model without
allowing unverified model output to become security fact.

## 7.5 LLM operating options

**Option A --- Local model** - A quantized 7B--14B-class model, subject
to hardware and model-license review. - Benefits: local processing and
reduced external data exposure. - Limitations: hardware requirements,
inference speed and variable extraction quality.

**Option B --- Hosted API** - Use only for permitted, non-sensitive or
appropriately protected material. - Benefits: less local compute and
potentially stronger language understanding. - Limitations: recurring
usage cost, network dependency and data-governance review.

The project must not depend on either option for deterministic
reasoning, evidence management or test execution.

------------------------------------------------------------------------

# 8. Threat Identification and Applicability

## 8.1 STRIDE analysis

Apply STRIDE to:

-   Individual system elements.
-   Communication interfaces.
-   Trust-boundary crossings.
-   Relevant services and diagnostic entry points.

STRIDE categories:

-   Spoofing.
-   Tampering.
-   Repudiation.
-   Information disclosure.
-   Denial of service.
-   Elevation of privilege.

STRIDE is a threat-identification framework, not a proof that a threat
applies. Every candidate must be checked against the actual system model
and evidence.

## 8.2 EMB3D property-to-threat mapping

MITRE EMB3D provides embedded-device properties, associated threats and
mitigations in a structured representation. SentinelX should use it as a
candidate generator:

1.  Identify a relevant device property.
2.  Map the property to candidate EMB3D threats.
3.  Identify the evidence required to establish applicability.
4.  Check the evidence and approved constraints.
5.  Record the result as affected, not affected or under investigation.
6.  Link candidate mitigations and tests.

Structured CWE, CAPEC and EMB3D information should be imported directly
and deterministically. RAG is not necessary for structured threat
records. Retrieval may be considered later for unstructured vendor
documents or long-form guidance.

## 8.3 CWE and CAPEC

-   **CWE** provides a common language for software and hardware
    weakness categories.
-   **CAPEC** provides attack-pattern descriptions.
-   **EMB3D** provides embedded-device properties, threats and
    mitigations.

These knowledge bases are complementary, not interchangeable. A mapping
to a CWE or CAPEC record does not prove the weakness exists in the
modeled system.

## 8.4 Threat applicability assessment

For each threat candidate, SentinelX checks:

-   Is the target component present?
-   Is the relevant interface present?
-   Is the path reachable in the model?
-   Are required permissions or privileges established?
-   Is authentication required?
-   Is the control present and supported by evidence?
-   Are the threat's prerequisites satisfied, unsatisfied or unknown?
-   Does the threat cross a relevant trust boundary?
-   Is there implementation or test evidence?

The result must include the reasoning and missing information.

------------------------------------------------------------------------

# 9. Datalog-Style Attack Reasoning

## 9.1 Why rule-based reasoning

A connected system may contain multi-hop attack scenarios. A single
component weakness may not be sufficient; the path may require an
external entry point, a reachable gateway, an exposed service and a
missing or bypassable control.

Datalog-style reasoning represents these relationships as facts and
rules. It allows SentinelX to derive a path and preserve the rules and
facts that support it.

MulVAL is an established logic-based network security analyzer that uses
Datalog to represent system information, vulnerability specifications
and reasoning rules. SentinelX borrows the reasoning pattern but must
define its own automotive facts, constraints and test links.

## 9.2 Example facts

``` text
component(TCU).
component(Gateway).
component(DiagnosticService).

communicates_with(TCU, Gateway).
exposes(Gateway, DiagnosticService).
external_entry_point(TCU).

authentication_status(DiagnosticService, unknown).
```

## 9.3 Example conceptual rule

``` text
candidate_path(Source, Target) :-
    external_entry_point(Source),
    communicates_with(Source, Gateway),
    exposes(Gateway, Target),
    authentication_status(Target, unknown).
```

This should produce a **candidate path requiring investigation**, not a
confirmed exploit.

A separate rule and condition evaluator must distinguish: - Path
topology. - Prerequisite state. - Evidence level. - Finding
disposition. - Dynamic test result.

## 9.4 Derivation trace

For every derived path, store:

-   Goal predicate.
-   Rules applied.
-   Input facts.
-   Source evidence.
-   Conditions evaluated.
-   Unknown prerequisites.
-   Result classification.
-   Related threat and finding identifiers.

A reviewer should be able to expand a path and see why each step exists.

## 9.5 Attack graph and attack tree

The attack graph is the underlying representation. An attack tree is a
human-readable view over it.

Use: - AND nodes where multiple prerequisites are required. - OR nodes
where alternative routes exist. - Defense nodes to represent
mitigations. - Explicit unknown/unsatisfied prerequisites. - Links to
evidence and tests.

## 9.6 Counterfactual mitigation analysis

Avoid an unsupported numerical optimizer. Instead, implement a concrete
what-if:

1.  Select a candidate mitigation.
2.  Add or modify the relevant control fact in a temporary model copy.
3.  Recompute affected attack paths.
4.  Show which paths remain, close or become unknown.
5.  Check explicit constraints such as approved routing or latency
    requirements where data exists.
6.  Present implementation effort qualitatively only when justified.

This is a controlled before/after reasoning operation, not a claim that
the system finds a globally optimal security design.

------------------------------------------------------------------------

# 10. Risk Assessment

## 10.1 Automotive TARA alignment

SentinelX should support an ISO/SAE 21434-style Threat Analysis and Risk
Assessment workflow. It does not claim to implement the entire standard.

For attack-feasibility reasoning, use the relevant factors:

-   Elapsed time.
-   Expertise.
-   Knowledge of the item or system.
-   Window of opportunity.
-   Equipment.

For impact analysis, consider: - Safety. - Financial impact. -
Operational impact. - Privacy.

The assessment should follow a documented method and retain the
evaluator's rationale. It should not invent precise probabilities.

## 10.2 Three-valued prerequisites before risk interpretation

A risk assessment should not hide uncertainty. If a key prerequisite is
unknown, record the uncertainty and request further evidence rather than
presenting a definitive exploitability claim.

## 10.3 CVSS boundary

CVSS may be included when assessing a specific CVE. It should not be
used as a universal score for a complete system-level attack path.

## 10.4 Risk output

A risk record should include: - Threat scenario. - Damage scenario. -
Attack path. - Feasibility factors and rationale. - Impact dimensions
and rationale. - Risk determination method. - Assumptions and
unknowns. - Reviewer. - Related controls and tests.

------------------------------------------------------------------------

# 11. Security Obligations and Executable Tests

## 11.1 Why obligations matter

A threat report is not enough. SentinelX should translate selected
findings into statements that can be validated.

A security obligation describes what the system must enforce or prevent.
A test specification describes how to evaluate that obligation.

## 11.2 Test specification schema

Each test must contain:

  Field                   Description
  ----------------------- -------------------------------------------------
  Test ID                 Unique test identifier
  Threat ID               Threat or finding being tested
  Obligation ID           Security obligation under evaluation
  Target component        ECU, interface or service
  Preconditions           Required initial system state
  Stimulus                Input or action applied
  Adversarial oracle      Expected rejection or containment of the attack
  Benign oracle           Expected preservation of legitimate behaviour
  Expected result         Defined secure outcome
  Execution environment   Simulator and version
  Evidence links          Source and model references
  Result                  Pass, fail, inconclusive or not run

## 11.3 Dual-oracle testing

A key feature is that tests evaluate both security and functional
preservation.

**Adversarial oracle:** Does the system reject or contain the
unauthorized action?

**Benign oracle:** Does the system still permit the legitimate action?

This reduces the risk of declaring a mitigation successful merely
because it blocks all requests, including valid ones.

## 11.4 Worked example: UDS protected diagnostic service

**Scenario:** A protected diagnostic service should not be accessible
before the required security-access procedure.

**Obligation:** The diagnostic ECU must reject unauthorized requests for
protected services while preserving access for an authorized diagnostic
session.

**Test outline:**

1.  Start the simulated ECU in its initial diagnostic state.
2.  Send a request for a protected service without the required
    authorization.
3.  Observe the response.
4.  Establish the permitted authenticated session in the simulation.
5.  Repeat the legitimate request.
6.  Record both outcomes and relevant logs.

**Adversarial oracle:** Unauthorized request is rejected according to
the specified protocol behaviour.

**Benign oracle:** Authorized request succeeds according to the
specified protocol behaviour.

The exact UDS service identifiers, session transitions and response
expectations must be defined from the chosen simulation profile and
applicable protocol specification. Do not invent protocol behaviour.

## 11.5 Test executors

The project should not build a complete automotive fuzzer.

Use a small executor abstraction that can invoke: - Custom Python
CAN/UDS test scripts. - `python-can`. - `udsoncan`. - A simulated UDS
ECU such as UDSim, if compatible with the selected environment. -
Selected existing tool modules where practical.

The test-spec schema should remain independent of the executor so
another simulator can be connected later.

------------------------------------------------------------------------

# 12. Simulation Environment and Safety

## 12.1 Simulation-only policy

All execution in the project prototype is restricted to a local
simulated environment. No tests are run against real vehicles,
production ECUs, public networks or systems without explicit
authorization.

## 12.2 Virtual CAN

Use Linux SocketCAN and virtual CAN (`vcan`) to exchange CAN frames
without physical CAN controller hardware.

Candidate stack: - Linux SocketCAN. - `vcan0` or multiple virtual CAN
interfaces. - `python-can`. - `udsoncan`. - A simulated ECU/diagnostic
server. - pytest for orchestration and result collection.

## 12.3 Environment layout

``` text
SentinelX Host
  |
  +-- SentinelX Core
  |
  +-- vcan0
        |
        +-- Simulated Gateway
        |
        +-- Simulated TCU
        |
        +-- Simulated Diagnostic ECU
        |
        +-- Test Executor
```

The simulation should be deterministic where possible. Each run should
record software versions, test configuration, seed values where
applicable, initial state and logs.

## 12.4 What simulation can and cannot establish

Simulation can demonstrate that: - A specified message or request is
sent. - A simulated ECU responds as configured. - A defined security
control blocks a test stimulus. - A legitimate test still succeeds. - A
selected attack path is supported or contradicted by the simulated
model.

Simulation cannot prove: - Real vehicle exploitability. - Hardware-level
timing behaviour. - Physical-layer robustness. - Complete ECU
implementation correctness. - Production safety or certification
readiness.

------------------------------------------------------------------------

# 13. Incremental Security Re-assurance

## 13.1 Core idea

SentinelX must not treat the assessment as a one-time report. When a
relevant artifact changes, it should identify which security conclusions
depend on that artifact and re-evaluate them.

## 13.2 Dependency model

Dependencies may include:

-   ARXML component → extracted ECU fact.
-   ARXML communication entry → connection fact.
-   Source-code function → interface or entry-point fact.
-   Configuration item → control fact.
-   Fact → constraint.
-   Fact and rule → attack path.
-   Attack path → finding.
-   Finding → obligation.
-   Obligation → test specification.
-   Test specification → test result.

## 13.3 Change-impact algorithm

1.  Hash source artifacts using SHA-256.
2.  Compare new and previous artifact versions.
3.  Identify changed model entities.
4.  Traverse reverse dependencies from changed entities.
5.  Mark dependent facts, rules, threats, paths and obligations as
    potentially stale.
6.  Select dependent tests.
7.  Re-run selected analysis and tests.
8.  Preserve previous results and create a new assessment run.
9.  Report selected tests, skipped tests and the dependency rationale.

## 13.4 Safety of selective test selection

The key evaluation requirement is zero missed affected tests in the
defined benchmark.

This is not a universal guarantee. It is a measured property of the
implemented dependency model and test suite. If dependency information
is incomplete, the system should conservatively widen the selected test
set or fall back to a full run.

## 13.5 CI integration

A basic GitHub Actions workflow can: - Validate the canonical model. -
Detect changed artifacts. - Run affected analysis passes. - Execute
selected simulation tests. - Export a report. - Fail a CI gate when
defined security obligations fail or required evidence is missing.

A CI gate should not automatically reject a change merely because an
unresolved threat exists. Gate policy must distinguish failing tests,
unresolved findings, accepted risks and review-required states.

------------------------------------------------------------------------

# 14. Existing Solutions and Competitive Landscape

The project must position itself honestly. The following systems and
research patterns already provide parts of the proposed workflow.

## 14.1 Threagile --- threat-model-as-code

**What it does:** Threagile is an open-source agile threat-modelling
toolkit. It models architecture using YAML, evaluates standard and
custom risk rules, and supports model-driven reporting.

**Pattern worth adopting:** - Canonical versioned architecture model. -
Custom rules. - Risk tracking. - Integration into development workflows.

**SentinelX distinction to investigate and demonstrate:** - Evidence
provenance attached to facts and findings. - Rule-derived automotive
attack paths. - Executable security obligations with dual oracles. -
Change-impact links from artifacts to security tests.

Do not claim that Threagile has no evidence or test capabilities without
a current feature-by-feature comparison. The proposal's distinction is
about SentinelX's intended integrated workflow, not a blanket claim of
competitor incapability.

## 14.2 MulVAL --- logic-based attack analysis

**What it does:** MulVAL uses Datalog to reason about network
configurations, vulnerabilities and multi-stage attack paths.

**Pattern worth adopting:** - Facts and rules. - Declarative attack
reasoning. - Derivation traces. - Extensible knowledge inputs.

**SentinelX adaptation:** - Automotive ECU and communication facts. -
Trust-boundary and diagnostic prerequisites. - Evidence-linked
derivations. - Links from attack paths to obligations and tests.

MulVAL is an important technical foundation, not a competitor that
SentinelX should claim to have invented or replaced.

## 14.3 MITRE EMB3D

**What it does:** EMB3D is a knowledge base of embedded-device
properties, threats and mitigations. Its machine-readable representation
supports tool integration.

**Pattern worth adopting:** - Device-property mapping. - Threat
candidate generation. - Mitigation knowledge. - Structured data import.

**SentinelX adaptation:** - Check each candidate against the actual
system model and evidence. - Preserve unknown applicability. - Link
candidate threats to attack paths, findings and executable tests.

EMB3D is a knowledge source and threat-model framework; it should not be
portrayed as a complete executable assurance compiler.

## 14.4 DefenseWeaver --- LLM-based automotive TARA

**What it does:** The NDSS paper "Automating Function-Level TARA for
Automotive Full-Lifecycle Security" introduces DefenseWeaver, an
LLM-based system for function-level automotive TARA, attack-tree
generation and risk evaluation.

**Why it matters:** It is a close research comparator. AI-based
automotive TARA is already an active research direction. Therefore,
SentinelX cannot claim novelty merely because it uses LLMs to generate
attack trees.

**SentinelX research distinction:** - AI proposes candidate facts and
hypotheses. - Deterministic rule reasoning governs derived paths. -
Every finding carries explicit evidence and disposition. - Security
obligations are executable and use adversarial and benign oracles. -
Relevant changes trigger selective re-assurance.

This is a proposed distinction that must be evaluated, not an
established superiority claim.

## 14.5 STRIDE and OWASP Threat Dragon

STRIDE provides a structured way to identify threat categories. OWASP
Threat Dragon supports threat modelling using diagrams and
threat/remediation workflows.

**Pattern worth adopting:** systematic threat identification and visual
review.

**SentinelX adaptation:** STRIDE is one analysis pass over the canonical
model. It is not the entire reasoning engine and does not independently
establish exploitability.

## 14.6 VEX --- vulnerability disposition

VEX provides structured statements about whether a product is affected
by a vulnerability, not affected, fixed or under investigation.

**Pattern worth adopting:** explicit disposition and justification.

**SentinelX adaptation:** apply a similar lifecycle to system-level
findings, while keeping evidence levels and internal mitigation tracking
separate from formal VEX statuses.

## 14.7 Regression test selection: Ekstazi and STARTS

Regression-test selection research investigates how to select tests
affected by code changes.

**Pattern worth adopting:** dependency-based test selection and safety
evaluation.

**SentinelX adaptation:** dependencies extend beyond source-code classes
to architecture facts, interfaces, controls, threats, obligations and
simulation tests.

## 14.8 Automotive testing tools

Relevant tools include: - `python-can` for CAN interfaces. - `udsoncan`
for UDS client functionality. - UDSim as a candidate simulated ECU
environment. - Caring Caribou and CANToolz as possible sources of
reusable test modules or patterns.

SentinelX should wrap selected tools behind its test-executor interface
rather than rebuild a complete fuzzer.

## 14.9 Comparative summary

  -----------------------------------------------------------------------
  Existing system /       Main strength           What SentinelX intends
  pattern                                         to add
  ----------------------- ----------------------- -----------------------
  Threagile               Threat-model-as-code    Evidence-linked
                          and custom rules        findings, test
                                                  obligations and
                                                  selective re-assurance

  MulVAL                  Logic-based attack-path Automotive-specific
                          reasoning               facts, evidence
                                                  governance and test
                                                  linkage

  EMB3D                   Embedded properties,    Evidence-checked
                          threats and mitigations applicability and
                                                  executable validation

  DefenseWeaver           LLM-based               Deterministic
                          function-level          evidence-governed
                          automotive TARA         reasoning and
                                                  dual-oracle testing

  STRIDE / Threat Dragon  Structured threat       Prerequisite-aware
                          identification and      attack reasoning and
                          modelling               lifecycle validation

  VEX                     Product-vulnerability   System-level finding
                          disposition             lifecycle and
                                                  provenance

  Ekstazi / STARTS        Dependency-based test   Re-assurance
                          selection               dependencies across
                                                  security artifacts and
                                                  obligations
  -----------------------------------------------------------------------

## 14.10 Competitive positioning statement

Existing tools and research provide architecture modelling, embedded
threat knowledge, logic-based attack graphs, AI-assisted TARA,
vulnerability disposition and regression-test selection. SentinelX
proposes to connect these capabilities through a common evidence-linked
security representation, deterministic prerequisite-aware reasoning,
executable obligations with adversarial and benign oracles, and
change-triggered re-assurance.

------------------------------------------------------------------------

# 15. Research Foundations and References

The following references are selected because they directly support a
design pattern or technical component. They do not prove that
SentinelX's proposed integration is novel or effective. Verify
bibliographic metadata and access the original work before using the
references in a formal academic submission.

## 15.1 Core research and technical references

1.  **Ou, X., Govindavajhala, S., and Appel, A. W. --- "MulVAL: A
    Logic-based Network Security Analyzer." USENIX Security Symposium,
    2005.**\
    Relevance: Datalog-based reasoning over system configurations and
    multi-stage attack paths.\
    https://www.usenix.org/conference/14th-usenix-security-symposium/mulval-logic-based-network-security-analyzer

2.  **Yang et al. --- "Automating Function-Level TARA for Automotive
    Full-Lifecycle Security." NDSS Symposium.**\
    Relevance: DefenseWeaver, an LLM-based automotive TARA approach.
    This is a close research comparator. Confirm the final proceedings
    metadata from the official NDSS paper page before formal citation.\
    https://www.ndss-symposium.org/ndss-paper/automating-function-level-tara-for-automotive-full-lifecycle-security/

3.  **MITRE EMB3D Threat Model.**\
    Relevance: Embedded-device properties, threats, mitigations and
    machine-readable STIX representation.\
    https://emb3d.mitre.org/\
    https://emb3d.mitre.org/subtabs/data.html

4.  **MITRE Common Weakness Enumeration (CWE).**\
    Relevance: Structured weakness taxonomy and mappings.\
    https://cwe.mitre.org/

5.  **MITRE Common Attack Pattern Enumeration and Classification
    (CAPEC).**\
    Relevance: Structured attack-pattern knowledge.\
    https://capec.mitre.org/

6.  **Threagile --- Agile Threat Modeling Toolkit.**\
    Relevance: Threat-model-as-code, YAML architecture representation
    and custom risk rules.\
    https://github.com/Threagile/threagile

7.  **OWASP Threat Dragon.**\
    Relevance: Open-source threat modelling and STRIDE-oriented
    workflows.\
    https://owasp.org/www-project-threat-dragon/

8.  **Linux Kernel Documentation --- SocketCAN.**\
    Relevance: CAN networking and virtual CAN support.\
    https://docs.kernel.org/networking/can.html

9.  **python-can Documentation --- SocketCAN.**\
    Relevance: Python integration and virtual CAN setup.\
    https://python-can.readthedocs.io/en/stable/interfaces/socketcan.html

10. **ISO/SAE 21434:2021 --- Road vehicles --- Cybersecurity
    engineering.**\
    Relevance: Automotive cybersecurity engineering and TARA concepts.
    The standard is copyrighted; consult a legitimate copy for exact
    normative requirements.\
    https://www.iso.org/standard/70918.html

11. **"Complying with ISO 26262 and ISO/SAE 21434: A Safety and Security
    Co-Analysis Method for Intelligent Connected Vehicle." Sensors,
    2024.**\
    Relevance: Discussion of attack feasibility factors and
    safety/security co-analysis.\
    https://www.mdpi.com/1424-8220/24/6/1848

12. **CISA --- Vulnerability Exploitability eXchange (VEX) resources.**\
    Relevance: Vulnerability disposition and justification concepts.\
    https://www.cisa.gov/resources-tools/resources/minimum-requirements-vulnerability-exploitability-exchange-vex

13. **Ekstazi / STARTS regression test selection research.**\
    Relevance: Dependency-based selection of affected tests. Use the
    original project papers and documentation for exact algorithmic
    details.\
    https://ekstazi.github.io/\
    https://github.com/TestingResearchIllinois/starts

14. **NIST OSCAL.**\
    Relevance: Machine-readable security assessment and control
    information. SentinelX borrows the evidence-ledger idea only; it
    does not implement the full OSCAL model.\
    https://pages.nist.gov/OSCAL/

15. **OWASP pytm.**\
    Relevance: Threat modelling as code using Python system descriptions
    and generated threat outputs.\
    https://github.com/OWASP/pytm

## 15.2 Research interpretation

The references support the feasibility of individual patterns: - Datalog
can represent security facts and derive attack paths. - Structured
embedded threat knowledge can be imported into software tools. -
Automotive TARA can be assisted by LLMs. - Architecture models can be
maintained as code. - Virtual CAN allows safe local protocol
experimentation. - Regression-test selection can use dependency
information.

The proposed research question is whether integrating these patterns
through a common evidence-linked IR improves attack-path validity,
reviewability, test traceability and change-impact safety in the defined
automotive prototype.

------------------------------------------------------------------------

# 16. Detailed Implementation Strategy

## 16.1 Development principles

-   Build one complete vertical workflow before adding advanced
    features.
-   Keep all facts and derived findings traceable.
-   Use deterministic parsers and structured imports wherever possible.
-   Use AI only where language understanding is useful.
-   Keep the core system functional without an LLM.
-   Use a small number of clearly defined data models.
-   Avoid infrastructure that does not strengthen the evaluated
    contribution.
-   Keep all execution simulation-only.

## 16.2 Suggested repository structure

``` text
sentinelx/
|
+-- app/
|   +-- dashboard/
|   +-- api/
|
+-- core/
|   +-- compiler/
|   +-- pipeline/
|   +-- model/
|   +-- provenance/
|
+-- ingestion/
|   +-- arxml/
|   +-- architecture_json/
|   +-- source_code/
|   +-- configuration/
|
+-- knowledge/
|   +-- cwe/
|   +-- capec/
|   +-- emb3d/
|
+-- reasoning/
|   +-- stride/
|   +-- rules/
|   +-- attack_graph/
|   +-- constraints/
|   +-- risk/
|
+-- evidence/
|   +-- ledger/
|   +-- findings/
|   +-- review/
|
+-- obligations/
|   +-- generator/
|   +-- schemas/
|
+-- testing/
|   +-- executors/
|   +-- virtual_can/
|   +-- uds/
|   +-- specifications/
|   +-- results/
|
+-- incremental/
|   +-- hashing/
|   +-- dependencies/
|   +-- selection/
|
+-- reporting/
|   +-- json/
|   +-- markdown/
|   +-- sarif/
|
+-- data/
|   +-- projects/
|   +-- runs/
|   +-- artifacts/
|
+-- tests/
+-- docs/
+-- scripts/
+-- pyproject.toml
+-- README.md
```

## 16.3 Phase-by-phase build plan

### Phase 1 --- Define the benchmark and canonical model

Deliverables: - Automotive prototype architecture. - Six to eight ECU
descriptions. - Initial ARXML or documented synthetic ARXML. -
Architecture JSON. - Canonical IR schema. - Evidence and finding
schemas. - Fifteen to twenty-five seeded weaknesses, recorded before
tool evaluation.

Acceptance: - Inputs parse into a consistent model. - Every extracted
entity retains provenance. - Schema validation catches malformed data.

### Phase 2 --- Build ingestion and extraction

Deliverables: - ARXML parser using `lxml` or a suitable AUTOSAR
parser. - Architecture JSON parser. - Selected C/C++ extraction using
Tree-sitter or Semgrep. - Artifact hashing and inventory. - Candidate
fact extraction interface.

Acceptance: - ECU and communication entities are extracted correctly on
the benchmark. - Unsupported fields are explicitly marked, not
guessed. - Extraction output is reproducible.

### Phase 3 --- Evidence and threat knowledge

Deliverables: - Evidence ledger. - Evidence levels. - Finding
classification and disposition. - Structured CWE, CAPEC and EMB3D
import. - STRIDE per element and boundary. - Human review workflow.

Acceptance: - Every finding has a justification and evidence
reference. - Unknown applicability remains unresolved. - Threat
knowledge records are versioned.

### Phase 4 --- Deterministic rule reasoning

Deliverables: - Typed fact representation. - Datalog-style rule
engine. - Prerequisite evaluation. - Three-valued conditions. - Attack
graph and AND/OR attack-tree view. - Rule derivation traces.

Acceptance: - Seeded paths can be derived. - Every path can be expanded
to its facts and rules. - Unknown prerequisites are visible. - A rule
test suite validates expected derivations.

### Phase 5 --- Risk and mitigation what-if

Deliverables: - TARA-style feasibility and impact record. - Rationale
fields. - Mitigation catalog links. - Before/after attack-path
comparison. - Optional Z3 satisfiability demonstration.

Acceptance: - No unsupported probabilities are generated. - Risk
decisions preserve rationale and assumptions. - What-if analysis reports
exactly which paths changed.

### Phase 6 --- Obligation and test generation

Deliverables: - Security obligation schema. - Test specification
schema. - AI-assisted draft generator with schema validation. -
Adversarial and benign oracles. - Manual approval of generated tests.

Acceptance: - Selected findings generate testable obligations. - Test
specifications are complete and machine-readable. - Generated tests
preserve traceability.

### Phase 7 --- Virtual CAN/UDS execution

Deliverables: - `vcan` environment. - Simulated gateway and diagnostic
ECU. - Selected UDS test scenario. - pytest integration. - Execution
logs and results.

Acceptance: - Unauthorized diagnostic request is rejected in the defined
simulation. - Authorized diagnostic request succeeds. - Test results
link back to obligations and evidence.

### Phase 8 --- Incremental re-assurance

Deliverables: - Artifact hashing. - Model dependency graph. -
Change-impact traversal. - Affected test selection. - CI workflow. -
Before/after assessment reports.

Acceptance: - A controlled gateway configuration change selects
dependent assessments and tests. - No affected test is missed in the
defined benchmark. - The selected test set and dependency rationale are
auditable.

### Phase 9 --- Dashboard, export and evaluation

Deliverables: - Streamlit dashboard. - Evidence explorer. - Attack-path
view. - Finding lifecycle. - Test result view. - JSON, Markdown and
SARIF export. - Baseline and ablation results. - Final technical report.

Acceptance: - A reviewer can trace a finding from source artifact to
test result. - Evaluation can be reproduced from recorded inputs and
configurations.

## 16.4 Suggested 12-week schedule

  -----------------------------------------------------------------------
  Week                    Main focus              Milestone
  ----------------------- ----------------------- -----------------------
  1                       Scope, literature,      Frozen project
                          benchmark architecture  specification

  2                       Canonical IR and schema Validated model

  3                       ARXML and JSON          Parsed network
                          ingestion               

  4                       Evidence ledger and     Traceable facts
                          threat imports          

  5                       STRIDE and threat       Candidate findings
                          applicability           

  6                       Datalog facts and rules Explainable paths

  7                       Attack trees,           Analysis output
                          constraints and TARA    
                          records                 

  8                       Obligations and test    Testable findings
                          specifications          

  9                       Virtual CAN and UDS     Executed test demo
                          simulation              

  10                      Incremental analysis    Change-triggered rerun
                          and CI                  

  11                      Dashboard, exports and  Integrated prototype
                          baselines               

  12                      Evaluation, ablations   Final demonstration
                          and report              
  -----------------------------------------------------------------------

This is an indicative schedule for a focused prototype. If the available
time is shorter, reduce the number of supported inputs and test
scenarios rather than removing evidence governance or the end-to-end
demonstration.

------------------------------------------------------------------------

# 17. Technology Stack and Rationale

  -----------------------------------------------------------------------
  Layer                   Technology              Reason
  ----------------------- ----------------------- -----------------------
  Main language           Python                  Fast integration and
                                                  research prototyping

  XML parsing             `lxml` / AUTOSAR parser ARXML ingestion

  Source parsing          Tree-sitter / Semgrep   Selected static
                                                  extraction

  Data schemas            Pydantic / JSON Schema  Typed and validated
                                                  facts

  Canonical model         YAML / JSON             Versionable and
                                                  human-readable

  Graph                   NetworkX                In-memory graph
                                                  construction and
                                                  traversal

  Rule reasoning          Small Datalog-style     Explainable rule
                          engine; evaluate        derivations
                          Soufflé                 

  Constraint checking     Z3                      Selected satisfiability
                                                  checks

  Threat knowledge        CWE, CAPEC, EMB3D       Structured candidate
                                                  generation

  Evidence storage        SQLite + JSON           Lightweight persistence

  Hashing                 SHA-256                 Artifact change
                                                  detection

  Test orchestration      pytest                  Repeatable test
                                                  execution

  CAN interface           Linux SocketCAN,        Simulation-only CAN
                          `vcan`, `python-can`    communication

  UDS                     `udsoncan`              Diagnostic test client

  ECU simulation          UDSim or a small custom Controlled diagnostic
                          simulator               behaviour

  Dashboard               Streamlit               Rapid research
                                                  prototype UI

  Reporting               JSON, Markdown, SARIF   Interoperable outputs

  CI                      GitHub Actions          Change-triggered
                                                  validation

  Optional AI             Local quantized model   Candidate extraction
                          or hosted API           and drafting only
  -----------------------------------------------------------------------

## 17.1 Why not a larger infrastructure stack?

The MVP does not need: - Neo4j. - Qdrant. - A separate PostgreSQL
service. - A distributed microservice architecture. - Kubernetes. - A
digital twin. - A full Bayesian network. - Firmware extraction
infrastructure. - Full hardware-in-the-loop facilities.

Use SQLite and NetworkX until measured scale requires something else.
The project is a research prototype, not a production SaaS platform.

## 17.2 Optional depth demonstrations

-   **Z3:** one explicit prerequisite or constraint satisfiability
    example.
-   **nuXmv:** one small hand-authored UDS SecurityAccess state machine,
    only if time remains.

Do not claim that ARXML automatically supplies the complete state
machine required for formal model checking.

------------------------------------------------------------------------

# 18. Evaluation Design

## 18.1 Evaluation objective

Evaluate whether SentinelX can improve the traceability and validity of
system-specific security analysis while maintaining executable
validation and safe selective re-assurance.

## 18.2 Benchmark

Create a synthetic but realistic AUTOSAR-style network containing: - Six
to eight ECUs. - A gateway. - Telematics and diagnostic paths. - CAN
communication. - Trust boundaries. - Authentication and routing
controls. - Fifteen to twenty-five seeded weaknesses.

Record the weaknesses and ground truth before running the tool. Have a
second person independently label the benchmark and report agreement.
Disclose that the benchmark is synthetic and limited in scale.

## 18.3 Baselines

1.  **Single-prompt LLM STRIDE:** tests unconstrained AI threat
    identification.
2.  **STRIDE rules only:** tests threat identification without evidence
    gating and graph-based prerequisite reasoning.
3.  **EMB3D mapping alone:** tests property-to-threat candidate
    generation without SentinelX's full applicability pipeline.
4.  **OWASP pytm or Threat Dragon:** an existing open-source
    threat-modelling workflow, if a fair and compatible benchmark can be
    constructed.
5.  **Threagile:** include as an additional threat-model-as-code
    comparison if the model can be represented fairly.
6.  **DefenseWeaver:** conduct a paper-level comparison unless its
    implementation and compatible benchmark inputs are available. Do not
    claim to reproduce it without doing so.

## 18.4 Metrics

  -----------------------------------------------------------------------
  Metric                              Definition
  ----------------------------------- -----------------------------------
  Seeded weakness precision           Correct identified seeded
                                      weaknesses / all identified
                                      weaknesses

  Seeded weakness recall              Correct identified seeded
                                      weaknesses / all seeded weaknesses

  Attack-path validity                Generated paths supported by the
                                      benchmark's prerequisites and
                                      validation evidence

  False-path rate                     Generated paths contradicted by
                                      prerequisites or invalid under the
                                      defined model

  STRIDE coverage                     Coverage of the defined per-element
                                      and per-boundary checklist

  Evidence coverage                   Share of findings with traceable
                                      supporting evidence

  Applicability accuracy              Correct affected, not-affected and
                                      unresolved classifications

  Extraction accuracy                 Correctness of AI-proposed facts
                                      against independently labelled
                                      facts

  Test effectiveness                  Ability of generated and executed
                                      tests to detect seeded weaknesses

  Regression efficiency               Selected tests compared with the
                                      full test suite

  Missed affected tests               Affected tests not selected after a
                                      change

  Analyst effort                      Review time and number of
                                      corrections required
  -----------------------------------------------------------------------

Define the denominator and ground-truth rules for every metric before
collecting results.

## 18.5 Ablation studies

**Ablation A --- Evidence gating** - Full SentinelX. - SentinelX with
evidence gating disabled.

Question: does evidence gating reduce unsupported or incorrectly
promoted findings?

**Ablation B --- Constraint-aware path pruning** - Full
prerequisite-aware rule reasoning. - Path generation without the same
constraint checks.

Question: does constraint-aware reasoning reduce false paths?

**Ablation C --- LLM consistency guardrails** - Single extraction. -
Repeated extraction with disagreement detection and human review.

Question: does the process identify ambiguous extractions more reliably?
Repeated agreement must not be interpreted as ground truth.

## 18.6 Change-impact experiment

1.  Execute the full test suite.
2.  Change a gateway routing or diagnostic configuration item.
3.  Identify the expected dependent facts, paths, obligations and tests.
4.  Run SentinelX's selection algorithm.
5.  Compare the selected tests with the independently labelled affected
    test set.
6.  Report tests executed, tests avoided and missed affected tests.

**Required benchmark result:** zero missed affected tests for the tested
change scenarios. Report this as an experimental result only if
achieved.

## 18.7 Retrospective real-world case study

Use the publicly documented 2015 Jeep Cherokee attack as a retrospective
scenario. Model the reported high-level chain involving external
connectivity, compromise of a connected head unit, movement to vehicle
networks and CAN-related consequences.

The purpose is to test whether the architecture and reasoning
representation can express a documented multi-hop scenario. It is not a
reproduction of the attack and must not involve a real vehicle.

## 18.8 Threats to validity

-   Synthetic benchmark may not represent production vehicle complexity.
-   Seeded weaknesses may favour the implemented rules.
-   Ground-truth labels may be subjective.
-   A small number of test scenarios limits generalization.
-   Simulation does not establish real-hardware behaviour.
-   Baseline tools may require different input representations.
-   LLM output varies by model, prompt and decoding configuration.
-   Rule completeness is limited by the implemented knowledge base.

These limitations must be included in the final evaluation report.

------------------------------------------------------------------------

# 19. Expected Outputs and Demonstration

## 19.1 Main outputs

1.  Parsed automotive architecture.
2.  Canonical versioned security model.
3.  Evidence-linked facts and constraints.
4.  STRIDE and EMB3D threat candidates.
5.  Rule-derived attack paths and derivation traces.
6.  Risk assessment records.
7.  Mitigation what-if comparisons.
8.  Security obligations.
9.  Executable test specifications.
10. Simulation results.
11. Finding lifecycle and evidence ledger.
12. Incremental re-assurance report.
13. JSON, Markdown and SARIF exports.
14. Evaluation results and ablation analysis.

## 19.2 Main demonstration scenario

The strongest demonstration should be one complete vertical workflow:

1.  Import an AUTOSAR-style network.
2.  Show the TCU, gateway and diagnostic ECU relationships.
3.  Extract facts and show their source evidence.
4.  Identify a candidate diagnostic threat.
5.  Derive a multi-step path through deterministic rules.
6.  Show an unknown or unsatisfied prerequisite explicitly.
7.  Ask the engineer for the missing information.
8.  Generate an approved security obligation.
9.  Generate a test with adversarial and benign oracles.
10. Execute it on virtual CAN/UDS.
11. Apply a simulated mitigation.
12. Recompute the affected path.
13. Change a related configuration artifact.
14. Re-run only the affected tests.
15. Display the complete traceability chain.

This demonstration communicates the ideology of SentinelX far more
effectively than a dashboard containing dozens of unrelated AI features.

------------------------------------------------------------------------

# 20. Cost Estimation

## 20.1 Costing assumptions

The following is an indicative student-prototype budget in Indian Rupees
(INR), not a vendor quotation. Actual prices depend on hardware already
available, model choice, cloud usage, software licensing, taxes and
institutional resources.

Assumptions: - One developer or a small student team. - Existing laptop
or desktop available. - Linux development environment, including WSL2
where appropriate. - Simulation-only testing. - Open-source libraries
wherever possible. - No purchase of real vehicle ECUs or CAN hardware
for the MVP. - No paid commercial threat-intelligence subscription. - No
production hosting requirement.

## 20.2 Estimated direct project costs

  ----------------------------------------------------------------------------
  Item               Low-cost estimate      Higher estimate Notes
  --------------- -------------------- -------------------- ------------------
  Development                       ₹0              ₹60,000 ₹0 if an adequate
  machine                                                   machine is already
                                                            available

  Linux /                           ₹0                   ₹0 Open-source
  development                                               
  tools                                                     

  Python                            ₹0                   ₹0 Open-source; check
  libraries and                                             licenses
  graph tools                                               

  Threat                            ₹0                   ₹0 Public CWE, CAPEC
  knowledge                                                 and EMB3D data
  sources                                                   

  Virtual CAN                       ₹0                   ₹0 Uses local Linux
  simulation                                                environment

  Local LLM setup                   ₹0              ₹15,000 Optional
                                                            hardware/storage
                                                            upgrade; model
                                                            licensing must be
                                                            checked

  Hosted LLM API                    ₹0               ₹5,000 Optional capped
                                                            experimentation
                                                            budget

  Domain /                          ₹0               ₹3,000 Optional project
  hosting                                                   website or demo
                                                            hosting

  Storage /                         ₹0               ₹2,000 Existing storage
  backup                                                    may be sufficient

  Contingency                   ₹1,000               ₹5,000 Miscellaneous
                                                            costs
  ----------------------------------------------------------------------------

**Indicative total:** - If a suitable machine is already available and
the model runs locally or AI is used sparingly: approximately
**₹1,000--₹5,000**. - With hardware or optional API/hosting upgrades:
approximately **₹15,000--₹90,000**, depending mainly on whether a new
development machine is needed.

These are planning ranges, not guaranteed market prices. Do not spend on
a GPU or hosted infrastructure before measuring whether the selected
extraction workload requires it.

## 20.3 Cost-control strategy

-   Use structured threat data rather than paying for RAG over public
    structured datasets.
-   Cache LLM requests.
-   Use an LLM only for extraction, hypothesis drafting and test
    drafting.
-   Keep a deterministic fallback.
-   Use virtual CAN rather than buying hardware for the initial
    demonstration.
-   Use SQLite and NetworkX rather than operating multiple databases.
-   Avoid cloud hosting until the prototype is stable.
-   Use a small benchmark to control test execution and model usage.

## 20.4 Development effort

A 12-week schedule is an indicative engineering plan. A realistic
one-person implementation may require approximately 250--400 focused
development hours, depending on familiarity with ARXML, automotive
diagnostics, graph reasoning and testing. A team can divide ingestion,
reasoning, simulation and evaluation, but the shared schema and
traceability design must remain centrally controlled.

------------------------------------------------------------------------

# 21. Risks, Mitigations and Project Boundaries

  -----------------------------------------------------------------------
  Risk                    Why it matters          Mitigation
  ----------------------- ----------------------- -----------------------
  Incomplete ARXML or     Missing architecture    Explicit unknown states
  documentation           facts can distort paths and reviewer
                                                  clarification

  LLM hallucination       False facts can         Schema validation,
                          contaminate analysis    provenance, human
                                                  approval

  Static rule             Unmodelled attacks may  AI hypothesis
  incompleteness          be missed               proposals, expert
                                                  review, disclosed rule
                                                  scope

  Incorrect attack-path   A path may be           Three-valued
  assumptions             topologically possible  prerequisites and
                          but operationally       simulation
                          impossible              

  Overstated risk score   False precision harms   ISO/SAE 21434-style
                          credibility             factors and rationale;
                                                  no invented
                                                  probabilities

  Simulation mismatch     Simulated behaviour may State simulation
                          not match real ECUs     limitations explicitly

  Unsafe testing          Real vehicle testing    Simulation-only policy
                          can cause harm          

  Unsafe selective rerun  A dependency may be     Conservative fallback
                          missed                  and zero-missed-test
                                                  benchmark

  Scope expansion         Too many tools can      Freeze MVP and apply
                          prevent a complete      scope gate
                          prototype               

  Weak ground truth       Evaluation can become   Independent second
                          circular                reviewer and agreement
                                                  reporting

  Tool compatibility      Existing simulators may Small executor
                          not integrate cleanly   interface and custom
                                                  fallback simulator

  Licensing / data rights Tool and model use may  Review licenses and
                          have restrictions       dataset terms before
                                                  distribution
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 22. Scope Control: Build, Optional and Future Work

## 22.1 Core MVP --- must build

-   Automotive/AUTOSAR-style network model.
-   ARXML and architecture JSON ingestion.
-   Canonical versioned YAML/JSON security IR.
-   Evidence provenance and evidence levels.
-   Finding classification and disposition.
-   CWE, CAPEC and EMB3D structured imports.
-   STRIDE per element and trust boundary.
-   Threat applicability checks.
-   Datalog-style attack reasoning and derivation traces.
-   Three-valued condition logic.
-   AND/OR attack paths and attack-tree view.
-   TARA-style risk record.
-   Security obligations.
-   Test specifications with adversarial and benign oracles.
-   Virtual CAN/UDS simulation.
-   Dependency-based change-impact analysis.
-   Selective test rerun.
-   Streamlit dashboard and report export.
-   Benchmark, baselines and ablations.

## 22.2 Optional if time allows

-   Z3 condition satisfiability demonstration.
-   Small hand-authored nuXmv UDS state machine.
-   Before/after attack-defense tree visualization.
-   CWE-guided clarification questions.
-   EMB3D mitigation tiers as recommendation metadata.
-   OSCAL-inspired evidence-ledger export structure.
-   SARIF export for selected findings.
-   A second simulation scenario.

## 22.3 Future work only

-   Full vehicle Ethernet and SOME/IP support.
-   Firmware extraction and binary analysis.
-   Hardware-in-the-loop testing.
-   Digital twin.
-   Full Bayesian attack probability modelling.
-   Quantitative mitigation-cost optimization.
-   Full formal verification across ECU state machines.
-   Multi-domain adapters for industrial, medical or aerospace systems.
-   Distributed enterprise deployment.
-   Full OSCAL implementation.
-   Automated production-vehicle penetration testing.

------------------------------------------------------------------------

# 23. Research Questions and Contribution Claims

## 23.1 Primary research question

Can an evidence-linked, deterministic, prerequisite-aware security
reasoning workflow improve the validity and traceability of automotive
embedded-system threat analysis while connecting findings to executable
tests and change-triggered re-assurance?

## 23.2 Secondary research questions

1.  Does evidence gating reduce unsupported threat findings compared
    with LLM-only analysis?
2.  Does constraint-aware rule reasoning reduce invalid attack paths?
3.  Can each generated security obligation be linked to a reproducible
    test with both adversarial and benign oracles?
4.  Can dependency-based re-assurance reduce unnecessary test execution
    without missing affected tests in the defined benchmark?
5.  Does provenance and guided clarification reduce reviewer effort?

## 23.3 Defensible contribution claims

The project may claim these as proposed contributions:

-   A canonical evidence-linked security intermediate representation for
    the defined automotive prototype.
-   A controlled neuro-symbolic workflow in which LLM-generated
    candidates are validated before entering deterministic reasoning.
-   Prerequisite-aware Datalog-style attack-path derivation with
    traceable rule explanations.
-   A security-obligation generation process that links findings to
    executable tests with adversarial and benign oracles.
-   A dependency model connecting engineering artifacts, security
    findings, obligations and tests for incremental re-assurance.
-   An empirical evaluation of evidence gating, path pruning and
    selective test execution on a documented benchmark.

Do not claim that these contributions are proven until the
implementation and evaluation are complete.

------------------------------------------------------------------------

# 24. Final Project Abstract

Modern automotive embedded systems consist of interconnected electronic
control units, communication networks, diagnostic interfaces and
software components, making cybersecurity assessment increasingly
complex. Existing approaches provide threat modelling, vulnerability
mapping, AI-assisted analysis and security testing as largely separate
activities, leaving a gap between identifying a potential threat and
establishing its applicability, validating its exploitability and
maintaining assurance after system changes.

**SentinelX is a neuro-symbolic security assurance compiler that
transforms automotive engineering artifacts into evidence-linked
security models, derives attack paths through deterministic rule-based
reasoning, and converts applicable threats into executable security
obligations and tests.**

The framework accepts AUTOSAR XML (ARXML), structured architecture
descriptions, selected C/C++ source code and configuration data,
together with structured threat knowledge from CWE, CAPEC and MITRE
EMB3D. It converts these inputs into a versioned intermediate security
representation containing system components, communication
relationships, trust boundaries, constraints, findings and evidence
references. Its analysis pipeline performs attack-surface extraction,
STRIDE-based threat identification, threat-applicability assessment,
prerequisite-aware attack-path generation, ISO/SAE 21434-style risk
assessment and security-obligation generation.

An LLM assists with information extraction, threat-hypothesis proposals
and test drafting. Its outputs are schema-validated and reviewed where
necessary; deterministic rules and executed tests, rather than
LLM-generated assertions, govern security conclusions. Findings retain
explicit evidence levels---declared, inferred, statically evidenced,
dynamically confirmed and human validated---while unresolved conditions
remain unknown instead of being automatically classified as
vulnerabilities.

Generated security obligations include preconditions, adversarial test
oracles and benign-behaviour oracles. These are evaluated in a
simulation-only automotive environment using virtual CAN and UDS
testing. A dependency-based incremental re-assurance mechanism
identifies affected security findings and tests following relevant
architecture, configuration or source-code changes.

The prototype will be evaluated using a synthetic AUTOSAR-style network
containing six to eight ECUs and fifteen to twenty-five seeded
weaknesses. Comparisons against LLM-only STRIDE analysis, rule-only
threat analysis, EMB3D mapping and an existing threat-modelling tool
will assess precision, recall, attack-path validity, evidence coverage,
analyst effort and regression-test selection safety.

The proposed contribution is an integrated, traceable workflow
connecting engineering evidence, deterministic security reasoning,
executable validation and change-triggered re-assurance for automotive
embedded systems.

------------------------------------------------------------------------

# 25. Final Positioning Statement

**SentinelX is not another AI vulnerability scanner. It is a security
assurance compiler designed to preserve the reasoning chain behind every
important security conclusion.**

Its core ideology is that security analysis should be continuously
explainable and testable:

-   A fact must have provenance.
-   A threat must have a system-specific applicability argument.
-   An attack path must expose its prerequisites.
-   An unknown condition must remain unknown.
-   A mitigation must be evaluated against both adversarial and
    legitimate behaviour.
-   A test result must link back to the obligation it validates.
-   A relevant system change must trigger re-assurance of the
    conclusions that depend on it.

The strongest demonstration is not the number of AI features, threat
categories or dashboard panels. It is one complete, reproducible chain
from an automotive engineering artifact to an evidence-backed attack
path, an executable security test, a mitigation and a selective
revalidation after change.

That is the project SentinelX should build and defend.

------------------------------------------------------------------------

## Appendix A --- Suggested Initial Test Cases

  -----------------------------------------------------------------------
  ID                Scenario          Adversarial       Benign oracle
                                      oracle            
  ----------------- ----------------- ----------------- -----------------
  T-001             Protected UDS     Request is        Authorized
                    service requested rejected          session can use
                    without                             service
                    authorization                       

  T-002             Diagnostic route  Gateway blocks    Approved
                    attempted from an route             diagnostic path
                    unapproved                          remains available
                    network                             

  T-003             Message sent from Receiver rejects  Approved sender's
                    an unapproved ECU or ignores        message is
                                      message according accepted
                                      to constraint     

  T-004             Stale or invalid  Message is        Valid fresh
                    message freshness rejected if       message is
                    value             freshness         accepted
                                      requirement is    
                                      part of the       
                                      approved model    

  T-005             Gateway           Old disallowed    Permitted routing
                    configuration     path remains      remains
                    changes           blocked           functional
  -----------------------------------------------------------------------

These are candidate scenarios. Exact protocol details, message formats
and expected responses must be defined by the simulation model and
approved constraints.

## Appendix B --- Suggested Finding Record

``` json
{
  "finding_id": "F-0001",
  "classification": "potential_threat",
  "disposition": "under_investigation",
  "title": "Potential unauthorized diagnostic access",
  "target_component": "DiagnosticECU",
  "threat_refs": ["TH-UDS-001"],
  "attack_path_refs": ["AP-001"],
  "evidence_level": "inferred",
  "condition_state": "unknown",
  "justification": "The modeled route exists, but authentication enforcement is not yet established by implementation evidence.",
  "missing_information": [
    "Diagnostic authentication configuration",
    "Gateway enforcement evidence"
  ],
  "obligation_refs": [],
  "review_required": true
}
```

## Appendix C --- Suggested Test Record

``` json
{
  "test_id": "TEST-UDS-001",
  "threat_id": "TH-UDS-001",
  "obligation_id": "OBL-UDS-001",
  "preconditions": [
    "Simulated diagnostic ECU is running",
    "Protected diagnostic service is configured"
  ],
  "stimulus": "Request protected service without required authorization",
  "adversarial_oracle": "Unauthorized request is rejected",
  "benign_oracle": "Authorized request succeeds",
  "environment": "SocketCAN vcan + simulated UDS ECU",
  "result": "not_run"
}
```

## Appendix D --- Key Definitions

-   **Evidence-linked security graph:** a graph in which important
    facts, relationships and findings retain their source provenance and
    validation state.
-   **Security intermediate representation:** the canonical structured
    model used by SentinelX analysis passes.
-   **Threat applicability:** the assessment of whether a candidate
    threat's required system properties and prerequisites hold.
-   **Datalog-style reasoning:** derivation of conclusions from typed
    facts and logical rules.
-   **Attack path:** a prerequisite-dependent sequence or graph of
    actions leading to an attacker objective.
-   **Security obligation:** a testable statement describing a required
    security property or control.
-   **Adversarial oracle:** the expected result for an unauthorized or
    malicious stimulus.
-   **Benign oracle:** the expected result for legitimate system
    behaviour.
-   **Incremental re-assurance:** selective re-analysis and test
    execution after relevant artifacts change.
-   **Finding disposition:** the current assessment state of a finding,
    such as affected, not affected or under investigation.

------------------------------------------------------------------------

**Document status:** Final proposed project specification. All
performance, novelty and effectiveness statements remain hypotheses
until supported by implementation and experimental results.
