# Sentinel-X Requirement Traceability

Statuses: NOT_STARTED / IN_PROGRESS / VERIFIED / BLOCKED.

| Requirement | Status | Implementation / test evidence |
|---|---|---|
| SX-001 Workspace | IN_PROGRESS | JDBC-backed project/artifact/snapshot/approval records and controller-recreation persistence test (`services/workspace-service/src/main/java/com/sentinelx/workspace/api/WorkspaceController.java`, `services/workspace-service/src/main/resources/schema.sql`, `services/workspace-service/src/test/java/com/sentinelx/workspace/api/WorkspaceControllerTest.java`); PostgreSQL startup remains unverified |
| SX-002 Artifact ingestion | IN_PROGRESS | Rust extraction endpoint; JSON topology fixture and bounded JSON validation |
| SX-003 Extraction | IN_PROGRESS | JSON component/connection extraction with JSON Pointer locators and E3 evidence |
| SX-004 IR Studio | NOT_STARTED | |
| SX-005 Architecture visualizer | NOT_STARTED | |
| SX-006 Adaptive knowledge | NOT_STARTED | |
| SX-007 Threat identification | NOT_STARTED | |
| SX-008 Deterministic validation | NOT_STARTED | |
| SX-009 Finding and risk workbench | NOT_STARTED | |
| SX-010 Attack path explorer | NOT_STARTED | |
| SX-011 Security obligations | NOT_STARTED | |
| SX-012 Adaptive test generation | IN_PROGRESS | Typed dual-oracle frontend plan binding and fixture variants |
| SX-013 Virtual laboratory | IN_PROGRESS | Approved digest validation, logical run execution and three outcome variants |
| SX-014 Mitigation studio | NOT_STARTED | |
| SX-015 Redesigned deliverables | NOT_STARTED | |
| SX-016 Incremental re-assurance | NOT_STARTED | |
| SX-017 Copilot | NOT_STARTED | |
| SX-018 Assurance and reports | NOT_STARTED | |
| SX-019 Workflow/recovery | NOT_STARTED | |
| SX-020 Security/operations | NOT_STARTED | |
| SX-021 Research evaluation | NOT_STARTED | |
