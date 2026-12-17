# Agent Instructions

This file is mandatory for every human contributor and coding agent working in this repository. These rules apply regardless of model, platform, or orchestration system (including Arena.ai).

## 1. Language policy — mandatory

Use English for **all repository-facing communication and artifacts**, including:

- Source-code comments, docstrings, identifiers where practical, and test descriptions.
- Markdown documentation and code examples.
- Issue titles, descriptions, comments, and status updates.
- Pull request titles, descriptions, review comments, and replies.
- Commit messages, branch names, and agent handoff notes.

Do not mix languages in repository artifacts. If the user gives instructions in another language, translate the intent into concise English before recording it in GitHub. Do not translate user-facing product copy unless the task asks for it.

## 2. Before changing code

The maintainer's initial repository bootstrap may establish the first baseline directly on `main`. This is a one-time setup exception; all subsequent implementation and documentation changes must use an Issue, an isolated agent branch, and a Pull Request.

1. Read this file and the relevant documents under `docs/`.
2. Inspect the current default branch and open Issues/PRs.
3. Find an existing Issue for the task. If none exists, ask the maintainer to create one or create one only when the agent has permission and the scope is unambiguous.
4. Claim the Issue before editing. Record the agent identifier, intended branch, files or components to be touched, and expected completion state in an Issue comment.
5. Check for another active claim or overlapping PR. Do not proceed on overlapping ownership without coordination.

## 3. Branch and workspace isolation

- Never work directly on `main`.
- Use one dedicated branch per Issue and per agent:
  `agent/<agent-id>/<issue-number>-<short-kebab-slug>`
- Example: `agent/arena-gpt/42-opportunity-source-parser`
- Use a separate Git worktree or isolated checkout for each concurrent agent.
- Never share a writable working directory between agents.
- Never push commits to another agent's branch unless the maintainer explicitly requests a handoff.
- Do not force-push, rebase another agent's branch, or rewrite published history.
- Keep each PR focused on one Issue. Split unrelated work.

## 4. File ownership and conflict prevention

- Declare intended files/components in the Issue claim before editing.
- Avoid editing shared foundational files (`AGENTS.md`, architecture docs, schemas, package manifests, CI workflows, shared configuration) unless the Issue explicitly owns that change.
- If a task requires a shared file currently owned by another active task, stop and coordinate; do not silently overlap.
- Prefer additive, isolated modules and small interfaces over broad refactors.
- Before opening a PR, fetch the latest base branch and resolve conflicts in your own branch.
- If scope changes or a new conflict appears, update the Issue claim and PR description.

## 5. TypeScript and code quality — mandatory

The application codebase uses TypeScript. Do not introduce JavaScript application modules unless they are required by an upstream tool or generated artifact and are explicitly documented.

- TypeScript compiler option `strict` must be `true`.
- Also enable `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables`, and `forceConsistentCasingInFileNames`.
- Do not weaken compiler options to make code compile.
- Avoid `any`; use `unknown` and narrow it. Any unavoidable `any` must have a local explanation and be isolated at an external boundary.
- Avoid non-null assertions and type assertions. When unavoidable at a validated boundary, explain why the invariant is guaranteed.
- Validate untrusted input at runtime; TypeScript types alone do not validate network or user input.
- Prefer discriminated unions, exhaustive switches, explicit return types on public APIs, and small typed interfaces.
- CI must run type-checking separately from tests and linting.
- Do not merge code with TypeScript errors, lint errors, or failing tests.

See [TypeScript Standards](docs/TYPESCRIPT_STANDARDS.md).

## 6. Commits

Use Conventional Commits:

```text
<type>(<scope>): <imperative summary>
```

Allowed types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`, `revert`.

Examples:

- `docs(governance): add multi-agent contribution rules`
- `feat(opportunities): add source freshness metadata`
- `fix(matching): reject ineligible word counts`

Rules:
- English only.
- Imperative, specific summary; normally  imperative mood and no trailing period.
- Keep commits focused. Do not use vague messages such as `update`, `fix stuff`, or `changes`.
- Reference Issues in the PR body; use `Closes #123` only when the PR fully resolves the Issue.

## 6. Pull Requests

- PR title must follow Conventional Commit style: `type(scope): summary`.
- PR title and every PR body section must be in English.
- Use the repository Pull Request template without removing required headings.
- Link the Issue and state whether it is fully resolved.
- Explain design decisions, tests actually run, limitations, risks, and follow-up work.
- Never claim a test passed unless it was actually run and its result was observed.
- Mark incomplete work as Draft. Do not present placeholders or mocked integrations as production-ready.
- Do not merge your own PR unless the maintainer explicitly delegates that authority.

## 7. Reviews and comments

- Keep all comments and review discussions in English.
- Be specific, respectful, and evidence-based.
- For a defect, state: location, impact, reproduction or reasoning, and suggested correction.
- Distinguish blocking issues from non-blocking suggestions.
- When replying to feedback, state what changed and cite the commit or test evidence.
- Do not resolve another reviewer's thread unless the concern is addressed.

## 8. Quality and safety

- Follow the existing architecture and avoid introducing dependencies without justification.
- Add or update tests for behavior changes.
- Validate error paths, permissions, stale data, and privacy boundaries where relevant.
- Never put secrets, private manuscript content, personal data, or real submission credentials in commits, Issues, logs, or PRs.
- Never submit a manuscript, pay a fee, accept rights terms, or withdraw a submission without explicit user approval.
- Do not bypass publisher restrictions, CAPTCHA, access controls, or anti-automation measures.
- Preserve source URLs and verification timestamps for opportunity data.

## 9. Completion and handoff

Before requesting review:

1. Run the relevant tests, linters, and build checks.
2. Inspect your own diff for unrelated changes, secrets, generated clutter, and accidental deletions.
3. Update documentation and schemas when behavior or contracts change.
4. Update the Issue with a concise English handoff: implemented, files changed, tests run, known limitations, and next steps.
5. Ensure the PR is linked to the Issue and has the required template sections.

If blocked, do not improvise across another agent's scope. Post an English blocker comment with the evidence and the exact decision needed from the maintainer.
