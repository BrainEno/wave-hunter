# WaveHunter

**Find your next opportunity. Focus on your craft.**

WaveHunter is an open, agent-callable network for discovering and preparing submissions to literary magazines, publishers, and writing contests.

The project is designed for independent writers and their personal AI agents. It aims to turn fragmented submission research into a transparent, source-grounded workflow: discover opportunities, check eligibility, understand editorial fit, prepare materials, and keep the writer in control of every consequential action.

> **Current status:** Foundation stage. The initial product scope is English-language fiction and poetry. Opportunity coverage, integrations, and automation are not yet production-ready.

## Why WaveHunter

Writers often spend as much time researching submission guidelines and tracking markets as they do preparing the work itself. Existing directories and submission platforms solve parts of this problem, but they are not necessarily callable as interoperable services by a writer's own agent.

WaveHunter is being built around three principles:

- **Agent-native:** personal agents should be able to discover and use WaveHunter through documented, machine-readable interfaces.
- **Evidence-first:** opportunity details must be traceable to official sources and carry verification timestamps.
- **Writer-controlled:** private manuscripts remain private, and users approve consequential actions such as submitting, paying, accepting terms, or withdrawing work.

## Initial scope

The first release focuses on:

- English-language fiction and poetry.
- Literary magazines, independent publishers, and writing contests.
- Opportunity discovery and eligibility filtering.
- Evidence-based submission-fit explanations.
- Submission-material preparation (cover letters, bios, synopses, and checklists).
- Submission tracking and user-controlled history.
- An interoperable Agent Network interface, with a browser-assisted workflow where permitted.

The initial release will **not** claim reliable acceptance probabilities without sufficient outcome data, automatically submit work without explicit approval, or assume that third-party publishers expose APIs or permit automation.

## Product workflow

1. Discover currently open opportunities.
2. Inspect official guidelines and source evidence.
3. Analyze a manuscript locally or with explicitly authorized processing.
4. Match the work against hard eligibility rules and editorial-fit signals.
5. Prepare submission materials.
6. Assist with a third-party form only where permitted.
7. Ask the writer to review and explicitly approve final submission, payment, and rights-related steps.
8. Track the outcome and keep the writer's data exportable.

## Project principles

- Official-source provenance for every actionable opportunity.
- Explicit freshness and uncertainty; never present stale data as verified.
- No fabricated acceptance odds or unsupported claims of editorial preference.
- No manuscript training, indexing, or sharing without separate, informed consent.
- Respect each publisher's AI-use policy and distinguish AI assistance from AI authorship.
- Human approval before irreversible or legally/financially consequential actions.
- Prefer open standards, portable data, and replaceable infrastructure.

## Repository map

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Mandatory instructions for all coding agents |
| `CONTRIBUTING.md` | Development, branch, commit, and PR rules |
| `docs/VISION.md` | Product vision and principles |
| `docs/PRODUCT_REQUIREMENTS.md` | Initial product requirements and boundaries |
| `docs/ARCHITECTURE.md` | Proposed system architecture |
| `docs/TYPESCRIPT_STANDARDS.md` | Mandatory strict TypeScript rules |
| `docs/AGENT_COORDINATION.md` | Multi-agent task ownership and conflict prevention |
| `docs/ARENA_AGENT_BOOTSTRAP_PROMPT.md` | Reusable launch prompt for Arena.ai agents |
| `docs/REPOSITORY_SETTINGS.md` | Recommended GitHub branch protection and security settings |
| `docs/COMMUNICATION_STANDARDS.md` | English-only communication and required formats |
| `docs/DATA_MODEL.md` | Opportunity and provenance data model |
| `docs/TRUST_AND_PRIVACY.md` | Privacy, consent, and safety requirements |
| `docs/SUBMISSION_WORKFLOW.md` | Writer-facing submission lifecycle |
| `docs/OPEN_AGENTIC_WEB.md` | Interoperability and competition-facing implementation notes |
| `docs/ROADMAP.md` | Phased delivery plan |
| `.github/` | Issue/PR templates and policy automation |

## Development status

This repository currently establishes product direction, engineering conventions, and an agent collaboration baseline. It does not yet contain a production application or a complete Agent Network implementation. See [the roadmap](docs/ROADMAP.md) for the planned sequence.

## Contributing

All project communication and repository artifacts must be written in **English**. Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before starting work. Every change must be scoped to an Issue and delivered through a dedicated branch and Pull Request.

## License

No open-source license has been selected yet. Unless and until a license is added, the repository is publicly visible but reuse is not granted by default.
