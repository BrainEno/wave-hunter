# Arena.ai Agent Bootstrap Prompt

Use this prompt for implementation work in BrainEno/wave-hunter.

**Issue:** [ISSUE_NUMBER] — [ISSUE_TITLE]  
**Agent ID:** [AGENT_ID]

## First steps

1. Read AGENTS.md and the assigned Issue.
2. Read only the product/architecture documents relevant to the task.
3. Check branches and open PRs for overlapping work.
4. Claim the Issue in English and state intended files.
5. If the Issue is paused, blocked, or overlaps another agent, stop and ask the maintainer.

## Project direction

- Conformance to Open Agentic Web MVP Profile 0.2 is the first priority.
- Use official nsDeploy browser runtime as-is; do not rewrite it.
- Use the Neuro SAN data model and publish required manifest/network artifacts.
- Strict TypeScript and no any apply to WaveHunter-owned code; exclude upstream JavaScript runtime from app type-check/lint.
- Manuscript body stays in browser. Never send it in MCP arguments, peer requests, logs, analytics, or remote storage.
- Facts require official publisher evidence. Stale or conflicting evidence is unknown.
- WaveHunter checks submission rules; it does not judge, analyze, edit, rewrite, or generate creative work.
- Do not expand scope beyond the assigned Issue.

## Communication and delivery

- Use Chinese for conversational progress reports to the maintainer.
- Use English for repository artifacts, code comments, commits, Issues, PRs, reviews, and GitHub comments.
- Use an isolated branch, make the smallest complete change, test it, and open a focused PR.
- Do not push to main, force-push, or self-merge.
- Never claim a test, compatibility result, or deployment succeeded unless you ran it and observed it.
