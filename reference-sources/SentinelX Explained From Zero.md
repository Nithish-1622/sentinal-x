# SentinelX Explained From Zero

## 1. The idea and the basic terms

SentinelX is a proposed tool that makes every security claim about a car's electronics show its proof. It reads the design files and works out how an attack might happen. It then turns that concern into a test, and rechecks it when the design changes.

Its rule is: AI may suggest; evidence and fixed rules must justify; tests must validate; changes must trigger rechecking.

Think of a building inspector. “This door is probably locked” is not enough. The inspector notes where that claim came from, tries the door without a key and checks that the key still works. After a renovation, the inspector checks again. You need these terms to follow the rest.

| Term | Simple meaning |
| --- | --- |
| ECU (electronic control unit) | A small computer in a car that does one group of jobs |
| CAN | A communication network that ECUs use to send messages to each other |
| TCU (telematics control unit) | The ECU that connects the car to the outside world |
| Gateway | An ECU that passes or blocks messages between parts of the network |
| Diagnostic ECU | In this prototype, the ECU or interface that offers diagnostic services |
| UDS | A standard “language” for car diagnostics |
| Protected service | A diagnostic action that only an authorized user should be able to use |
| Authentication and authorization | Proving who you are, and checking what you may do |
| Trust boundary | A point where messages pass between areas that are trusted differently |
| Threat, weakness, attack path | What could go wrong; a flaw that allows it; the chain of steps to get there |
| ARXML | A structured file format from AUTOSAR, a car software standard, that describes parts of the design |

## 2. The problem

**Knowing that something could be attacked is different from showing that it applies to this car, testing it and keeping that answer up to date.**

A car is a network of ECUs. One weakness may matter only if an attacker can also reach it and get past the controls on the way. So a list of possible weaknesses is not enough.

### What is already used

| Approach | How it works | What it does well | What SentinelX still wants to connect |
| --- | --- | --- | --- |
| STRIDE, OWASP Threat Dragon | Check a design against six threat types, often using diagrams | Systematic threat finding and review | Proof that preconditions hold, and checks by test |
| Threagile | Describes the design in a text file and applies risk rules | Repeatable, customizable threat modelling | Evidence, automotive attack paths, tests and rechecking as one chain |
| MulVAL | Applies logic rules to facts about a network | Explainable multi-step attack paths | Car-specific facts, evidence states and test links |

### Who is affected:

Security engineers and reviewers must reconstruct the reasoning by hand. Development teams may spend time on threats that don't apply, or miss ones that do.

If a real weakness reaches a vehicle, its owners and maker could face safety, privacy, financial or operating harm.

Without a better link between these pieces, a report can look complete while resting on guesses, or stay unchanged after the design has moved on.

### Why try another approach:

Each tool covers part of the job. SentinelX proposes one connected record from design file to test result. This does not mean the other tools lack all of these abilities. The proposal says a current feature-by-feature comparison is still needed.

### Why it happens:

Design files, code, settings, threat lists and test results often sit in different places and tools. This causes four gaps:

1. Scattered evidence: it is hard to see which file supports a conclusion.

2. Unclear applicability: a general threat may not be possible in this design.

3. No link to tests: advice such as “protect diagnostics” may never become a test.

4. Outdated conclusions: a setting changes, but nobody knows which old results to recheck.

## 3. The proposed solution

**SentinelX keeps each claim attached to its evidence, assumptions, required conditions, tests and change history.**

The proposal calls it a “compiler”. Like a code compiler, it turns input files into one structured form, analyzes it step by step and produces checkable output.

That structured form is a shared security model. It is a versioned map of ECUs, connections, controls, facts, findings and tests.

The proposal calls it the intermediate representation (IR).

| Part | Its job | How it addresses the gaps |
| --- | --- | --- |
| Readers and extractors | Pull facts from design files, code and settings. The LLM may suggest more | Brings scattered input together |
| Evidence manager | Records where each fact came from and who reviewed it | Makes claims traceable |
| Shared security model | Holds the facts and the links between them | Gives every later step the same data |
| Threat analysis | Suggests possible threats from STRIDE and threat catalogs | Gives candidates to check |
| Rule engine | Checks conditions and builds attack paths | Shows why a path might apply |
| Risk assessment | Records how feasible and harmful a threat is, with reasons | Helps decide what matters |
| Test runner | Runs tests in a simulated car network | Records observed behaviour |
| Change-impact engine | Finds what depends on a changed file | Rechecks outdated conclusions |
| Reports and dashboard | Show the chain from source to result | Lets a person review it |

The prototype is deliberately small: about six to eight simulated ECUs, using CAN and UDS. It does not test real vehicles, prove a car is secure, certify compliance or replace security engineers.

## 4. Demo: one example from start to finish

**The question we follow: can a message from the car's internet-connected side use a protected diagnostic function without authorization?**

### Stage 1: The starting situation

A team is designing a simulated car network. The TCU connects to the outside world. Messages can pass from it through the gateway to the Diagnostic ECU.

The team's requirement says: protected diagnostic services require an authenticated session. They want to know whether the design really enforces this.

For the demo, assume the test builders secretly left the authorization check out of the simulated Diagnostic ECU. This planted flaw is called a seeded weakness. SentinelX is not told about it.

### Stage 2: Where the usual approach stops

A general threat review might report: “An attacker may gain unauthorized diagnostic access. Add authentication.”

That is a sensible warning. But if the review stops there, these questions stay open:

- Can messages from the TCU really reach the diagnostic service?

- Is the authentication requirement actually enforced?

- Does a fix still let the authorized user in?

- If the gateway changes later, is the answer still valid?

This illustrates a gap in a report-only workflow. It is not a measured result for any particular tool.

### Stage 3: SentinelX receives the inputs

The engineer starts an assessment. In the integrated version, a later file change can also start one automatically.

| Input | Comes from | What it tells SentinelX here |
| --- | --- | --- |
| ARXML and architecture JSON | System design | TCU, gateway, Diagnostic ECU and their links |
| Requirement and approved constraints (YAML) | Requirements; reviewer | Protected services need authentication |
| Selected C/C++ code and settings | Developers | Routing and, if present, access checks. In our first run, enforcement cannot be established |
| CWE, CAPEC, EMB3D data | Public catalogs | Possible weaknesses, attack patterns and threats |

### Stage 4: Inside SentinelX, step by step

Step 1: Read the files. The readers pull out components and links. The LLM may suggest more facts from written documents. Each suggestion must match a fixed format and name its source. A person approves unclear or important ones. A fingerprint (hash) of each file is saved.

- Output: candidate and approved facts, passed to the evidence manager.

Step 2: Attach evidence. Every fact gets a source and an evidence level.

| Fact | Source | Evidence level | State |
| --- | --- | --- | --- |
| TCU communicates with gateway | ARXML entry | E3, found in a file | Satisfied |
| Gateway routes to the diagnostic service | Routing setting | E3, found in a file | Satisfied |
| Protected services need authentication | Requirement | E1, declared | Approved as a requirement |
| The service enforces authentication | No implementation proof | None yet | Unknown |

The requirement says what should happen. It does not prove what does happen.

The five levels are: E1 declared, E2 inferred by a model, E3 found in files, E4 reproduced in simulation, and E5 validated by a person. They describe the kind of proof. They are not a score, and E5 does not erase what the underlying proof was.

- Output: facts with proof attached, stored in the shared model.

Step 3: List possible threats. STRIDE checks six types: pretending to be someone else (spoofing), tampering, denying an action (repudiation), leaking information, blocking service and gaining extra privileges. Here, gaining extra privileges is relevant. The threat catalogs add related candidates.

- Output: a candidate threat, “unauthorized diagnostic access”. It is not yet a confirmed vulnerability.

Step 4: Apply fixed rules. In plain words:

IF the TCU is an external entry point, AND it can reach the gateway, AND the gateway exposes the diagnostic service, AND authentication status is unknown, THEN report a candidate path that needs investigation.

Each condition has one of three states: satisfied, unsatisfied or unknown. Unknown never silently becomes “safe” or “vulnerable”. The engine saves the rule and facts it used, so a reviewer can open every step.

- Output: attack path AP-001, drawn as an attack tree (AND = all steps needed; OR = alternative routes).

Step 5: Record the finding and risk. The engine passes AP-001 on, and finding F-0001 is created.

| Field | Value now | Meaning |
| --- | --- | --- |
| Classification | Potential threat | The other choices are observed weakness and assumption |
| Disposition (current status) | Under investigation | The other choices are affected, not affected and fixed |
| Missing information | Proof that authentication is enforced | What is needed next |

The risk record covers feasibility (time, expertise, knowledge of the system, window of opportunity, equipment). It also covers impact (safety, money, operation, privacy). A person records the reasons. No probability is invented. The unknown condition stays visible.

SentinelX then asks the engineer: “Where is authentication enforced for this service?” In our demo, the engineer cannot show it, so a test is needed.

Step 6: Create the obligation and test. An obligation is what the system must enforce. Here: reject unauthorized requests for the protected service, and still allow authorized ones.

The LLM may draft the test. The format is checked and a person approves it. An oracle is the rule that decides whether the observed behaviour is correct.

| Test part | In TEST-UDS-001 |
| --- | --- |
| Starting condition | Simulated ECUs are running in their initial state |
| Attack check (adversarial oracle) | Request without authorization must be rejected |
| Normal-use check (benign oracle) | Request after valid authorization must succeed |
| Overall pass | Both checks must pass |

Exact UDS codes and replies must come from the chosen simulation setup and protocol specification.

Step 7: Run the test. The test runner (pytest) sends messages over virtual CAN, a software CAN network. The simulated gateway passes them to the simulated Diagnostic ECU.

- Without authorization: the ECU accepts the request. Attack check: fail.

- With valid authorization: the request succeeds. Normal-use check: pass.

- Overall: fail. The logs are saved.

- Output: F-0001 now has simulation evidence (E4). After the permitted review step, it becomes an observed weakness with status affected, in this simulated system only. The LLM cannot make this change.

### Stage 5: How the parts work together

The LLM only helps with suggesting facts and threats, explaining reasoning and drafting questions and tests. It cannot confirm a weakness, call a threat feasible, turn unknown into satisfied, approve a constraint or override a test. The rest of the core still works without it.

### Stage 6: Handling the problem

First, try the fix on paper. The engineer adds “the ECU checks authorization” to a temporary copy of the model. The rules run again and show whether AP-001 closes, stays open or becomes unknown. This what-if is only a prediction. It proves nothing about the code.

Then fix and retest. A developer adds the check to the simulated ECU. The same test shows why two checks matter:

| ECU behaviour | Attack check | Normal-use check | Overall |
| --- | --- | --- | --- |
| Accepts everything (our first version) | Fail | Pass | Fail |
| Blocks everything | Pass | Fail | Fail |
| Blocks unauthorized, allows authorized | Pass | Pass | Pass |

With the last result and a recorded justification, the reviewer can mark F-0001 fixed. The old failed run stays in the history.

Then something changes. A week later, a gateway setting accidentally adds an unapproved route from the infotainment ECU (the screen and media computer) to the Diagnostic ECU. The approved rules say this route must be blocked.

1. The file's hash (SHA-256) no longer matches. SentinelX compares the versions.

2. It finds the changed routing entry.

3. It follows the dependency links: route → connection fact → attack paths → findings → obligations → tests.

4. It marks those items stale, meaning possibly outdated, and reruns analysis.

5. It selects the dependent tests: the diagnostic access test and TEST-ROUTE-002, which checks the blocked route.

6. It skips a message-sender test only because no dependency links it to this change. If the links are incomplete, it must select more tests or run them all.

| Selected test | Result in this demo | What it means |
| --- | --- | --- |
| TEST-UDS-001 (authorization) | Pass | The ECU fix still works |
| TEST-ROUTE-002 (unapproved route) | Fail: the gateway forwards the message. The approved route still works | A new routing problem exists |

SentinelX records a new finding, F-0002, for review. The ECU check still protects the service, but the route breaks the gateway rule. The developer removes the route, and the affected tests run again.

### Stage 7: The final outcome

| At the start | At the end of the demo |
| --- | --- |
| “Diagnostics might be attacked” | A path with named facts and rules |
| Authentication unknown | Missing check reproduced in simulation, then fixed |
| Advice to add authentication | A test of both attack and normal use |
| One-time answer | Rechecked after the gateway change |

The reviewer can trace: design file → fact → threat → rule → attack path → obligation → test → result → change → retest.

What still remains uncertain: passing shows only that the simulated system behaved correctly for these tests. It does not show that a real car is safe. Missing facts, missing rules or missing dependency links can still hide problems. A team that builds its own simulator also builds its assumptions into the results.

## 5. The technologies and their real roles

Each row shows where a tool fits in the demo. These are proposed choices, not a finished build.

### Reading and storing

| Technology: what it is | Why and what it does here | In → out | Demo stage |
| --- | --- | --- | --- |
| lxml or an AUTOSAR parser: file reader | Reads the ECU and route descriptions | ARXML → components, links | Step 1 |
| Tree-sitter or Semgrep: code analysis tools | Look for relevant interfaces and checks in code | C/C++ → code facts | Step 1 |
| LLM, local or hosted: language AI | Suggests facts and threats, explains, drafts questions and tests. Sensitive data needs care | Text → unapproved drafts | Steps 1, 5, 6 |
| Pydantic or JSON Schema: format checkers | Reject badly formed data. A correct format does not make a claim true | Draft record → accepted or rejected | Steps 1, 6 |
| YAML and JSON: structured text formats | Hold the versioned model and constraints | Facts → shared model | Step 2 |
| SQLite: small file database | Stores evidence and history, alongside JSON | Records → searchable history | All |
| NetworkX: graph library | Holds and walks the map of linked items | Links → paths, dependencies | Step 4, change |

### Reasoning

| Technology: what it is | Why and what it does here | In → out | Demo stage |
| --- | --- | --- | --- |
| STRIDE: six-type threat checklist | Prompts the access threat | Model → candidates | Step 3 |
| CWE, CAPEC, EMB3D: security catalogs | Name weaknesses and attack patterns; link device properties to threats and fixes. A match is not proof | Entries and properties → candidates | Step 3 |
| Datalog-style engine (Soufflé to be evaluated) | Applies fixed IF–THEN rules | Facts, rules → path and explanation | Step 4 |
| TARA, following ISO/SAE 21434 concepts: threat and risk analysis | Records feasibility and impact. It is not certification | Path, judgments → risk record | Step 5 |
| Z3: logic solver (optional) | Checks whether selected conditions can all be true together | Constraints → possible or not | Optional |
| nuXmv: state-model checker (optional) | Checks one small hand-written diagnostic access model | State model → property result | Optional |

### Testing, rechecking and reporting

| Technology: what it is | Why and what it does here | In → out | Demo stage |
| --- | --- | --- | --- |
| SocketCAN with vcan: Linux virtual CAN | Carries messages with no physical hardware | Messages → delivered messages | Step 7 |
| python-can, udsoncan: Python libraries | Send CAN messages and diagnostic requests | Test actions → requests, replies | Step 7 |
| UDSim or a custom simulator | Imitates diagnostic ECU behaviour | Request → reply | Step 7 |
| pytest: test runner | Runs checks and collects results | Test → pass or fail, logs | Step 7, retest |
| SHA-256: file fingerprint | Detects that a file changed. It does not say which findings are affected; dependency links do | File → hash | Step 1, change |
| GitHub Actions: automation service | Runs selected checks after a change. A “gate” can block a build on failed obligations | Change → run and status | Stage 6 |
| Streamlit: Python dashboard tool | Shows the trace and statuses | Records → screens | Review |
| JSON, Markdown, SARIF: report formats | Share results with people and tools | Records → reports | Final |

Borrowed ideas: VEX inspires the status labels. NIST's OSCAL inspires the evidence ledger, the running record of the assessment. The prototype does not implement full OSCAL. “Mitigated” is tracked separately from VEX-style statuses.

The design is neuro-symbolic: the neural part (LLM) suggests, and the symbolic part (typed facts and rules) reasons.

## 6. What is new and what is not

The proposed contribution is how the pieces are connected, not the individual pieces. STRIDE, Datalog, attack trees, VEX, AI threat modelling and selective regression testing already exist.

| Reused idea | What SentinelX changes or adds | Why it matters in the demo |
| --- | --- | --- |
| Design described as a file | One car-focused model where facts and findings carry evidence | The route and authorization claims can be traced |
| Logic-based attack paths | Car-specific facts, three states, links to evidence and tests | Missing authentication proof stays visible |
| LLM-assisted analysis | AI output is checked before the rules use it | A guess cannot become a finding's proof |
| Security testing | Each obligation has an attack check and a normal-use check | Blocking everything does not pass |
| Selective retesting | Dependencies run from design files through claims to tests | The route change triggers related checks |
| VEX-style status | Applied to system-level findings | F-0001 has a justified lifecycle |

How to say it safely: “We propose and will evaluate one traceable workflow from automotive design evidence to rule-based attack paths, two-sided tests and rechecking after change.”

### Not yet established:

- The proposal does not prove that this combination is new. A current feature-by-feature comparison and a literature review are needed. Its summary calls the continuous path an “absence”, so be careful repeating that.

- It does not show that SentinelX is better than DefenseWeaver or any other tool.

- Dual checks are not claimed as a new invention on their own.

- This walkthrough is based on your proposal. I did not independently verify its references or tool descriptions.

One design gap to fix before building: the sample rule fires only while authentication is unknown. Once a check is shown to be missing, that rule stops matching. You need another rule for the “confirmed missing” case. Also define each state against a clear statement. “Authentication is enforced = satisfied” blocks the path. “Unauthorized access is possible = satisfied” supports it.

## 7. Expected outcomes and how to prove them

No experimental results exist in the proposal yet. Its benefits are expectations to test. The demo results above are hypothetical.

| In our example | Report-only approach (illustrative) | SentinelX (expected) |
| --- | --- | --- |
| Initial answer | A warning | A path with evidence and unknowns |
| Proof | May need manual follow-up | An approved test with saved logs |
| Checking the fix | May not be defined | Attack and normal use both checked |
| After the route change | May stay unchanged | Dependent items marked stale and retested |

A careful engineer with existing tools could do these things too. The evaluation must show what SentinelX improves.

The test plan: build a synthetic network of 6–8 ECUs with 15–25 seeded weaknesses. Record the correct answers before running the tool, and have a second person label them independently.

Compare against: single-prompt LLM STRIDE, STRIDE rules only, EMB3D mapping only, and pytm or Threat Dragon if a fair setup is possible. Threagile is an extra comparison if it can be represented fairly. DefenseWeaver is compared on paper unless it can really be run.

| Question | Measurement |
| --- | --- |
| Are the reported weaknesses right? | Precision: correct seeded ones ÷ all reported |
| How many were found? | Recall: correct seeded ones ÷ all seeded |
| Are the attack paths sound? | Path validity and false-path rate |
| Are claims supported? | Share of findings with traceable evidence |
| Are threats judged correctly? | Accuracy of affected, not affected and unresolved |
| Does the AI extract facts correctly? | Comparison with independently labelled facts |
| Do the tests work? | Ability to detect seeded weaknesses |
| Is the threat checklist covered? | STRIDE coverage per component and trust boundary |
| Is rechecking efficient and safe? | Tests selected vs the full set; affected tests missed |
| Does it help people? | Review time and number of corrections |

Ablation studies switch off or compare one feature to see its effect: evidence gating (requiring proof before a claim is promoted), constraint-based path pruning, and repeated LLM extraction. Repeated agreement between AI answers is not proof.

The change test: the target is zero missed affected tests in the tested scenarios. To check it, label which tests should be affected independently, and run the full suite for comparison. Even success would not guarantee zero misses in every system.

A second check: the proposal also plans to model the publicly documented 2015 Jeep Cherokee attack. The aim is to see whether the model can express a multi-step chain. It is not a reproduction of the attack.

Limits to state openly: a small synthetic benchmark; planted flaws may favour your own rules; labels may be subjective; baseline tools need different inputs; AI output varies; rules may be incomplete; simulation is not real hardware.

## 8. The whole project on one page

Problem (a warning without connected proof) → gap (evidence, applicability, tests and change are not linked) → proposal (one traceable record that is rechecked).

Input (design files, code, settings, requirements, threat catalogs) → processing (extract, attach evidence, find threats, apply rules, build and run tests) → output (paths, findings, test results, reports, recheck list).

1. Read the design: TCU → gateway → Diagnostic ECU.

2. Prove each fact's source. Authentication enforcement is unknown.

3. Suggest a threat: unauthorized diagnostic access.

4. Reason with rules: a candidate path to investigate.

5. Record the finding and its risk, and ask for missing proof.

6. Require that unauthorized requests fail and authorized ones work.

7. Test in simulation: the planted missing check is exposed.

8. Fix it, then pass both checks.

9. Recheck after the route change: the new routing flaw is caught, removed and retested.

**Memory line: Read → Prove → Suggest → Reason → Record → Require → Test → Fix → Recheck.**

### Explain it in 30 seconds

“A general security warning doesn't show whether an attack applies to a particular car design, or stays valid after changes. SentinelX is a proposed tool that links design evidence to rule-based attack paths and approved tests. AI can suggest, but cannot decide. Each test checks that the attack is blocked and normal use still works. When files change, it reruns the affected checks. We still have to build it and measure whether it works better. It runs only in simulation.”
