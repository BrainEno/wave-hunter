# ADR-0001: Start with a Modular Monolith

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The project is at foundation stage. The domain and workload are not yet validated. Prematurely introducing multiple services or distributed infrastructure would increase deployment and operational complexity.

## Decision

Start with one deployable application and a relational database, organized into explicit modules for catalog, provenance, matching, agent interface, creator workspace, and authorization.

## Consequences

- Easier local development and deployment.
- Clear module boundaries preserve future extraction options.
- Background jobs and caching can be added when measured requirements justify them.
- Redis, Kafka, and microservices are not MVP prerequisites.
