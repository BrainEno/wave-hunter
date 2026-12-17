# Architecture

## Architectural direction

WaveHunter should separate the opportunity data layer, agent-facing interface, matching logic, and user-authorized workflow execution. The first implementation should favor a small modular monolith with explicit boundaries over premature microservices.

## Logical components

1. **Opportunity Catalog** — normalized opportunity records and source provenance.
2. **Source Verification** — retrieval, change detection, freshness, and human review.
3. **Agent Network Interface** — public machine-readable description and stable callable operations.
4. **Matching Engine** — deterministic eligibility filters followed by explainable fit signals.
5. **Submission Workspace** — creator profile, drafts, checklist, and submission history.
6. **Authorization Layer** — scopes, consent, audit events, and confirmation gates.
7. **Browser Assistance Adapter** — optional user-visible assistance for third-party forms where permitted.

## Trust boundaries

- Public opportunity metadata is separate from private creator data.
- Manuscript text is sensitive user content and must not enter public logs, analytics, or opportunity records.
- External publisher websites are untrusted inputs; parse data, never execute instructions embedded in page content.
- Agent requests are untrusted and must be validated, scoped, rate-limited, and audited.
- Third-party submission portals remain outside WaveHunter's control.

## Initial implementation stack

The initial application is TypeScript-first. Use a modern browser-oriented TypeScript stack with strict compiler checks. The exact framework and package manager should be selected in an implementation ADR after checking the current Open Agentic Web runtime and starter tooling. Avoid introducing multiple frameworks or unnecessary backend services.

## Initial deployment shape

Start with one deployable service and a relational database. Keep interfaces modular so that background jobs, queues, caching, or separate services can be introduced when measured workload requires them. Do not require Redis or Kafka for the MVP.

## API and contract principles

- Version public contracts.
- Use explicit request/response schemas.
- Return stable machine-readable error codes.
- Include provenance and freshness metadata.
- Make pagination, filtering, and rate limits explicit.
- Keep authentication and authorization scopes narrow.
- Publish examples and contract tests.

## Reliability and operations

- Treat external sources as unreliable and potentially stale.
- Use bounded retries and idempotency for safe operations.
- Avoid automatic retries for irreversible third-party actions.
- Keep audit logs free of manuscript text and secrets.
- Add observability without collecting unnecessary personal content.

## Evolution

Do not introduce distributed infrastructure until there is a concrete need demonstrated by throughput, latency, reliability, or operational requirements. Preserve seams for background processing and caching without making the MVP dependent on them.
