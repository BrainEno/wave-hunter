# WaveHunter

**Check the rules. Keep the work yours.**

WaveHunter helps independent writers verify whether literary submission opportunities' published rules fit their work. It reads official guidelines, checks concrete constraints, and helps plan a compliant submission sequence. It does not judge literary merit, analyze style, rewrite manuscripts, or generate creative work.

## Challenge MVP

- English-language fiction and poetry.
- Official-source evidence for every material rule.
- Deterministic eligibility and conflict checks: pass, fail, unknown.
- Submission scheduling using simultaneous-submission rules, open windows, fees, and evidenced response times.
- Static publisher nodes that can publish machine-readable guidelines.
- Manuscript text stays in the browser; word count is calculated locally.

No accounts, Career Memory, manuscript uploads, deep analysis, form filling, automatic submission, database, queue, Redis, Kafka, or microservices.

## Current status

`main` currently contains the documentation and architecture baseline. Application implementation is under review in open PRs #7, #8, and #9; these branches are not yet merged or deployed. Their source code and local tests do not establish end-to-end Open Agentic Web conformance. See the [roadmap](docs/ROADMAP.md), [compliance checklist](docs/OPEN_AGENTIC_WEB_COMPLIANCE.md), and [latest gap analysis](docs/OPEN_AGENTIC_WEB_GAP_ANALYSIS.md) for the verified status and remaining blockers.

## Normative challenge specification

The challenge rules require the specification published at the start of the submission period. That snapshot is MVP Profile 0.2 (2026-11-06), commit [fd872b9](https://github.com/cognizant-ai-labs/agentic-web/commit/fd872b9221aeb8ff762b75a5badbf84b23c133cc). The official repository later published Profile 0.3; do not silently treat it as the contest baseline.

- [Official rules](https://cognizant-agenticweb.devpost.com/rules)
- [Pinned Profile 0.2](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md)
- [nsDeploy reference runtime](https://github.com/cognizant-ai-lab/nsdeploy)

## License

The official Devpost overview describes the challenge as an open-source initiative and says that what participants build is open source. The formal rules do not separately state that a GitHub repository must be public or name a required license. This repository is public but currently has no LICENSE. The maintainer must choose a license before we publish reusable project code or community tools; do not add one without approval.
