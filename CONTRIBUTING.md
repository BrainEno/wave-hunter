# Contributing to WaveHunter

Thank you for helping build WaveHunter. This project is designed to support independent writers through transparent, interoperable agent workflows.

## Required reading

Before contributing, read:

1. [Agent instructions](AGENTS.md)
2. [Agent coordination protocol](docs/AGENT_COORDINATION.md)
3. [Communication standards](docs/COMMUNICATION_STANDARDS.md)
4. The relevant architecture and product documents.

## Development workflow

1. Select or create one well-scoped GitHub Issue.
2. Claim it using the protocol in `docs/AGENT_COORDINATION.md`.
3. Create an isolated checkout/worktree and a branch named `agent/<agent-id>/<issue-number>-<slug>`.
4. Implement only the agreed scope.
5. Add tests and update documentation as appropriate.
6. Run relevant checks and inspect the final diff.
7. Open a PR using the repository template.
8. Provide an English handoff and wait for review.

## Commit format

Use Conventional Commits:

`type(scope): imperative summary`

Examples:

- `feat(matcher): add hard eligibility filters`
- `fix(sources): handle missing verification dates`
- `test(api): cover invalid agent requests`

## Pull request requirements

A PR must:

- Link one primary Issue.
- Explain the user or system problem.
- Describe the implementation and important design choices.
- List tests actually executed and their results.
- Disclose limitations, risks, and follow-up work.
- Include screenshots or recordings for meaningful UI changes.
- Be written entirely in English.

## Tests and quality

Use the test and lint commands defined by the relevant package once implementation begins. Do not invent successful test results. If a check cannot run, state why and provide the closest available validation.

## Scope discipline

Avoid opportunistic refactors. Do not change shared schemas, CI, dependencies, or foundational docs as collateral work. Propose a separate Issue when a broader change is needed.

## License and contributions

The repository currently has no selected open-source license. Do not assume that public visibility grants permission to reuse the project. Contribution terms may be formalized when the project selects a license.
