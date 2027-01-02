# ADR 0001: Align local verification with repository runtime pins

- Status: Accepted
- Date: 2027-01-02

## Context

The approved technical specification lists candidate runtime versions, while
the current toolchain files, CI workflow, and service image may select different
versions. Treating those values as interchangeable would make verification
claims ambiguous.

## Decision

- Use uv 0.14.0 for the AI service because it is pinned in CI and the AI
  Dockerfile. This selected repository pin supersedes the technical-spec seed
  0.13.9.
- Use Rust 1.101.0 because it is pinned in `rust-toolchain.toml` and CI. This
  selected repository pin supersedes the technical-spec seed 1.100.0.
- Use Python 3.13 for the AI service for current implementation and locked
  verification, matching its `.python-version` and container baseline. Python
  3.14.11 remains unverified for release until dependency compatibility is
  established.
- CI uses Temurin JDK 21. Local Java tests may use the available JDK 21, but
  record a differing vendor distribution and do not claim exact CI parity.
- Keep Docker/PostgreSQL and Linux vcan checks blocked until the required
  runtime and isolated Linux environment are available. GNU Make is deferred
  for local checks that can use the existing PowerShell scripts.

## Consequences

Record the selected repository pins and their verification evidence in
`docs/implementation/DEPENDENCIES.md`. Missing local tools remain blockers for
the corresponding checks; this decision does not imply those checks passed.
