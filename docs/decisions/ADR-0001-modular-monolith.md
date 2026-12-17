# ADR-0001: Start with a Small Static-Data Application

- **Status:** Accepted for challenge MVP
- **Date:** 2026-12-17

## Context

The project is early, the challenge deadline is close, and the data model/workload is not yet validated. A database or distributed architecture would add operational work without helping the conformance gate.

## Decision

Start with one small browser application, a static JSON dataset, and only the small hosted MCP capability needed for the conformance demo. Keep domain logic modular and testable, but do not add a relational database, queue, Redis, Kafka, or microservices for the challenge MVP.

A future database or background job system requires measured evidence such as multi-user write contention, durable workflow needs, refresh scheduling, or data volume that static JSON cannot handle.

## Consequences

- Simple deployment and low operational overhead.
- Static records are versioned and reviewed with their evidence.
- The qualification/scheduling core remains independent of the UI and MCP transport.
- Future infrastructure is a measured follow-up, not an assumed prerequisite.
