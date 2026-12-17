# ADR-0004: Use the Official nsDeploy Browser Runtime

- Status: Accepted for challenge MVP
- Date: 2026-12-17

## Context

The challenge requires a browser runtime. Profile 0.2 names nsDeploy as a reference implementation. Rewriting its agent loop in TypeScript would duplicate protocol behavior and consume the limited schedule.

## Decision

Use the official nsDeploy browser runtime without rewriting it. Keep upstream runtime assets separate from WaveHunter-owned code and exclude them from TypeScript project references and application lint scopes. Preserve the upstream Apache-2.0 license and notices if files are copied.

Pin a reviewed nsDeploy commit/release before implementation. The source inspected for this decision was nsDeploy main commit **11cd3acea436d67179cadc79c4b11d584d8959d1** (2026-12-16). The repository declares Apache-2.0. This source inspection is not an integration test.

Attach the interactive consent UI. Do not instantiate the runtime headlessly without an onConsent handler: the inspected runtime's headless fallback permits contact when no consent UI is attached.

## Consequences

Strict TypeScript and no-any apply only to WaveHunter-owned code. Test the pinned runtime against Profile 0.2 before claiming conformance. Do not silently fork upstream behavior.
