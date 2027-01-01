# WHAT IS SENTINEL-X?

SentinelX is an AI-assisted cybersecurity analysis and validation system designed for embedded systems.

The main purpose of this system is not just to identify possible security threats, but also to understand them, analyze how they can affect the system, validate them through testing, and provide security assurance.

For our demonstration, we are using an automotive embedded system, where multiple electronic control units communicate with each other.

## What do we provide to the system?

"First, we provide the engineering inputs. These are the actual design and development files of the embedded system.

We accept different types of inputs, such as:

- ARXML files, which describe the automotive architecture and ECU information.

- C and C++ source code, which contains the software implementation.

- Architecture JSON files, which describe the ECU connections and network topology.

- Configuration files, which contain build, security and communication settings.

So, instead of depending on just one document or file format, SentinelX is designed to understand information from multiple engineering sources.

## What does the system already know?

Along with the engineering inputs, we provide a threat knowledge base.  This contains existing cybersecurity knowledge and references.

For example:

- STRIDE, which helps identify different categories of security threats.

- MITRE EMB3D, which provides knowledge about embedded-device threats.

- CWE, which describes common software weaknesses.

## 4 STEPS OF WORKFLOW:

## STEP 1

### System input

Engineers provide system information in multiple formats:

- Architecture diagrams

- Source code (C/C++)

- JSON / YAML configuration files

- System requirements

- Component and communication details

- Security documentation

## STEP 2

### Input processing and understanding

The system extracts components, connections, functions, communication paths and security controls.

All information is converted into a common structured representation called the Intermediate Representation (IR).

This gives every later stage a shared understanding of the system.

## STEP 3

### AI-based threat identification

AI analyzes the system and compares its architecture, code and behaviour with security knowledge.

It identifies possible threats, suspicious configurations, missing controls and potential attack scenarios.

EVIDENCE: It also explains why a particular component or communication path could be vulnerable.

AI suggestions are candidates, not confirmed vulnerabilities.

## STEP 4

### Rule engine and attack-path validation

The identified threats are passed to a rule engine.

It checks:

- Whether the required attack conditions exist.

- Whether communication between components is possible.

- Whether security controls prevent the attack.

- Whether multiple weaknesses can form an attack path.

- Whether information is missing or uncertain.

It uses defined rules and constraints to validate the possible attack paths.

Unknown conditions remain unknown; they are not automatically treated as safe or vulnerable.

## STEP 5

### Scenario-specific test generation

Based on the actual system and identified threats, AI can generate additional tests beyond predefined test cases.

For example, if a diagnostic service is exposed through a particular gateway route, SentinelX can propose a test specifically for that route and its authorization requirements.

The test is checked for correctness and submitted for human approval before execution.

## STEP 6

### Test execution and result classification

Approved tests are executed in a simulated environment.

Both types of tests are important:

- Attack test: Does the unauthorized action get blocked?

- Normal-use test: Does the authorized operation still work?

Results are recorded and classified using separate measures such as:

- Risk: High / Medium / Low.

- Evidence: Strong / Moderate / Weak.

- Confidence: High / Medium / Low.

- Status: Confirmed, potential, unresolved or fixed.

These are different dimensions. High confidence does not necessarily mean high risk.

## STEP 7

### Mitigation recommendation

SentinelX explains the identified threat, its cause, the supporting evidence and possible solutions.

It also considers whether the suggested fix could affect normal system functionality.

## STEP 8

### Change-impact analysis and retesting

When source code, configurations or architecture change:

- Identify what has changed.

- Find related security findings and tests.

- Mark outdated conclusions.

- Execute the affected tests again.

- Check whether the fix still works and normal functionality is preserved.

## What does SentinelX provide?

"After completing the analysis and validation, the system produces several outputs.

These include:

1. Evidence-linked security model: A structured view of the system with supporting evidence.

2. Threats and attack paths: Identified threats and the possible paths through which an attacker could exploit them.

3. Security obligations and executable test cases: What needs to be protected and how it should be tested.

4. Validated results: Test execution results showing pass or fail.

5. Change-impact report: Information about which findings and tests are affected by design changes.

6. Assurance dashboard: A consolidated view of security findings, evidence and test results.

## Incremental Re-Assurance – What happens when the design changes?

"One important feature of SentinelX is that the security assessment should not stop after the first analysis.

In real-world development, the architecture, source code and configurations keep changing. So, whenever a change happens, SentinelX follows an incremental re-assurance process.

First, it detects the changes. Then, it performs dependency analysis to identify which security findings and tests are affected.

Instead of running every test again, it selectively reruns the impacted tests. Finally, it updates the security findings, evidence and reports.”

## Eg: Thief and bank

## Where the usual approach stops:

A general threat review might report: “An attacker may gain unauthorized diagnostic access. Add authentication.”

That is a sensible warning. But if the review stops there, these questions stay open:

- Can messages from the TCU really reach the diagnostic service?

- Is the authentication requirement actually enforced?

- Does a fix still let the authorized user in?

- If the gateway changes later, is the answer still valid?

This illustrates a gap in a report-only workflow. It is not a measured result for any particular tool.

## Who uses and how it supports them?

Security engineers can analyze threats, developers can understand and resolve weaknesses, test engineers can execute and validate tests, safety assessors can review security assurance, and program managers can monitor the overall security status.

Complete Redesigned output: Both IR and a dedicated altered, upgraded version of the inputed documents!

## LIMITATION:

Knowledge base dependent

Passes only theoretically

## INNOVATIONS:

1. Intermediate Representation

2. Evidence based results

3. Adaptive system for any security engineer

4. Rule based validation with Separate Rulesets required, Human approval

5. Categorising, ranking, filtering with risk with strong/weak dashboard

6. Automatic Test cases are generated other than default test, adaptive to scenario and request permission from user to evaluate

7. Unwanted risks are identified & avoided based on risk, but also notified

8. Recommendation of changes are also provided with considering the change impact on normal functionality! TWO SIDED TESTING!

9. Incremental Re-assurance ensures not a brute force testing of all cases again, Execute only the test upon changes made and parts related to it.

## BENEFITS:

1. Faster Process

2. Reduced Man Power

3. Accurate Results

4. Automated Execution

5. Latent Edge Case scenarios are handles
