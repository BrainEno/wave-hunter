# Communication Standards

English is the single language for all project-facing communication. This requirement applies to every human and agent, independent of the language used in private conversation.

## Language and tone

- Write in clear, concise, professional English.
- Use standard technical terminology.
- Do not mix languages within an Issue, PR, Commit, review, or repository document.
- Avoid vague claims, marketing language, and unsupported statements.
- Distinguish observed facts, assumptions, proposals, and unresolved questions.
- Preserve exact error messages and command output when evidence matters.

## Commit messages

Format:

`<type>(<scope>): <imperative summary>`

Allowed types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`, `revert`.

Examples:

- `feat(catalog): add opportunity search filters`
- `fix(provenance): reject missing source URLs`
- `docs(agents): define task ownership protocol`

## Issue titles

Use an imperative, specific title. Prefix with a category when useful:

- `[Feature] Add genre-aware opportunity filters`
- `[Bug] Preserve timezone in deadline parsing`
- `[Research] Verify publisher AI-use policies`
- `[Task] Define the opportunity source schema`

Issue descriptions must state context, expected behavior, acceptance criteria, scope boundaries, and dependencies.

## Pull request titles

Use Conventional Commit format:

`type(scope): imperative summary`

Examples:

- `feat(matching): add hard eligibility checks`
- `fix(submissions): prevent duplicate draft creation`
- `docs(governance): standardize agent handoffs`

## Pull request body

Use the repository PR template. Required sections:

1. Summary
2. Related Issue
3. Scope
4. Implementation Details
5. Validation
6. Risks and Limitations
7. Agent Handoff
8. Checklist

Do not remove headings. Use `Not applicable` with a reason when a section does not apply.

## Comments and reviews

Use this pattern for substantive feedback:

```markdown
**Type:** BLOCKING | NON-BLOCKING | QUESTION

**Location:** `path/to/file:line`

**Observation:** <what the code or behavior currently does>

**Impact:** <why it matters>

**Recommendation:** <specific change or clarification>

**Evidence:** <test, reproduction, or source>
```

For simple status comments, state the current status, evidence, blocker (if any), and next action.

## Progress reports

```markdown
## Progress Update

- **Status:** IN_PROGRESS | BLOCKED | READY_FOR_REVIEW
- **Completed:** <concrete work>
- **In progress:** <concrete work>
- **Validation:** <commands and observed results>
- **Blockers:** <none or details>
- **Next step:** <specific action>
```

## Automation boundary

The pull request workflow validates the title convention, branch naming, and required body sections. It does not reliably determine the natural language of every sentence. English-only compliance is therefore enforced through this policy, templates, agent instructions, and maintainer review rather than a brittle language-detection check.

## Accuracy requirements

Never claim that code is tested, secure, complete, deployed, or production-ready without evidence. Label mocks, assumptions, and incomplete integrations explicitly.
