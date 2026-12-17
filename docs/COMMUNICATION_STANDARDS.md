# Communication Standards

## Language boundaries

- Use English for repository artifacts and GitHub communication: source comments, docs, Issues, PRs, commits, reviews, handoffs, and status comments.
- Use Chinese for conversational progress reports to the maintainer in Arena/chat unless the maintainer asks otherwise.
- Do not mix languages inside a single GitHub artifact.
- Distinguish observed facts, assumptions, proposals, and unresolved questions.
- Avoid vague claims and unsupported statements.

## Commit messages

Use Conventional Commits:

type(scope): imperative summary

Allowed types: feat, fix, docs, test, refactor, perf, build, ci, chore, revert.

## Issues and pull requests

Use specific titles. Issue descriptions should state context, expected behavior, acceptance criteria, scope boundaries, and dependencies.

Use the repository PR template. Include:
1. Summary
2. Related Issue
3. Scope
4. Implementation Details
5. Validation
6. Risks and Limitations
7. Agent Handoff
8. Checklist

Keep all PR content and GitHub discussion in English. Do not remove required template headings.

## Reviews and comments

Be specific, respectful, and evidence-based. For defects, state location, impact, reproduction/reasoning, and a concrete recommendation. Distinguish blockers from suggestions. Never claim a test passed unless it was run and observed.

## Progress reports

Chat/Arena updates to the maintainer should be in Chinese and concise. Include current status, concrete completed work, actual validation, blockers, and the next action. These conversational updates are not copied into GitHub.

## Accuracy

Label mocks, assumptions, and incomplete integrations explicitly. Do not describe a feature as complete, secure, deployed, or conformant without observable evidence.
